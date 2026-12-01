/**
 * The basemap's MapLibre style, and the rules that make it drawable without a connection
 * (feature 6.9, ADR-075). Plain module, deliberately: no React, no I/O.
 *
 * MapLibre's own offline packs cannot keep a `pmtiles://` source (tested on Android 13.6.1: the
 * pack fetched the fonts and the sprite and no tile). The phone keeps the **map file itself**
 * instead, with the sprite and the fonts it is drawn with, and the map is handed a copy of the
 * style that reads all three from the phone. Fonts and sprite matter as much as the tiles:
 * offline, a style whose sprite cannot load draws nothing at all.
 *
 * The style is fetched from a server, so it is read strictly (SECURITY.md §4): a style this file
 * cannot turn into an offline one is refused rather than half-kept.
 */

/** The team's pilot basemap: Protomaps light, Finnish labels, 60 × 60 km around Jyväskylä. */
export const BASEMAP_STYLE_URL =
  'https://github.com/khawajaawais1/picky-berry-assistant/releases/download/basemap-pilot-20261130/style.json';

/**
 * The character ranges kept for each font: Basic Latin and Latin-1 (ä, ö, å), Latin Extended-A,
 * combining marks, Cyrillic (Russian names along the border) and general punctuation (“–”, “’”).
 * A range not kept leaves only those characters undrawn; the map itself still draws.
 */
export const GLYPH_RANGES = [
  '0-255',
  '256-511',
  '768-1023',
  '1024-1279',
  '1280-1535',
  '8192-8447',
] as const;

export class BasemapStyleError extends Error {
  constructor(reason: string) {
    super(`The basemap style cannot be kept offline: ${reason}`);
    this.name = 'BasemapStyleError';
  }
}

export type BasemapSource = { type: string; url?: string; [key: string]: unknown };

export type BasemapStyle = {
  version: 8;
  sources: Record<string, BasemapSource>;
  sprite: string;
  glyphs: string;
  layers: readonly Record<string, unknown>[];
  [key: string]: unknown;
};

/** One file an offline map downloads: where from, and where it goes inside the map's folder. */
export type BasemapFile = { url: string; path: string };

const PMTILES = 'pmtiles://';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttps(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('https://');
}

/** Reads a style from the server, refusing anything this module cannot keep on the phone. */
export function parseBasemapStyle(value: unknown): BasemapStyle {
  if (!isRecord(value)) throw new BasemapStyleError('it is not a style object');
  if (value.version !== 8) throw new BasemapStyleError('it is not a version 8 style');
  if (!Array.isArray(value.layers) || !value.layers.every(isRecord)) {
    throw new BasemapStyleError('it has no layers');
  }
  if (!isHttps(value.sprite)) throw new BasemapStyleError('its sprite is not one https address');
  if (
    !isHttps(value.glyphs) ||
    !value.glyphs.includes('{fontstack}') ||
    !value.glyphs.includes('{range}')
  ) {
    throw new BasemapStyleError('its fonts are not one https address template');
  }
  if (!isRecord(value.sources)) throw new BasemapStyleError('it has no sources');

  for (const [id, source] of Object.entries(value.sources)) {
    if (!isRecord(source) || typeof source.type !== 'string') {
      throw new BasemapStyleError(`source “${id}” is not a source`);
    }
    if (source.url === undefined) continue;
    if (typeof source.url !== 'string' || !source.url.startsWith(PMTILES)) {
      throw new BasemapStyleError(`source “${id}” is not one map file the phone can keep`);
    }
    if (!isHttps(source.url.slice(PMTILES.length))) {
      throw new BasemapStyleError(`source “${id}” is not served over https`);
    }
  }

  return value as BasemapStyle;
}

/** The font stacks a style's text is set in, as plain lists or inside expressions. */
function fontStacks(style: BasemapStyle): string[] {
  const stacks = new Set<string>();
  const isStack = (value: unknown): value is string[] =>
    Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');

  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (value[0] === 'literal' && isStack(value[1])) {
      stacks.add(value[1].join(','));
      return;
    }
    value.forEach(walk);
  };

  for (const layer of style.layers) {
    const layout = layer.layout;
    if (!isRecord(layout)) continue;
    const font = layout['text-font'];
    if (isStack(font)) stacks.add(font.join(','));
    else walk(font);
  }
  return [...stacks];
}

function tilesPath(sourceId: string): string {
  return `tiles/${sourceId}.pmtiles`;
}

/** Everything an offline map downloads, for a style `parseBasemapStyle` accepted. */
export function offlineBasemapFiles(style: BasemapStyle): BasemapFile[] {
  const tiles = Object.entries(style.sources)
    .filter(([, source]) => typeof source.url === 'string')
    .map(([id, source]) => ({
      url: (source.url as string).slice(PMTILES.length),
      path: tilesPath(id),
    }));

  const sprite = ['', '@2x'].flatMap((density) =>
    ['json', 'png'].map((ext) => ({
      url: `${style.sprite}${density}.${ext}`,
      path: `sprites/sprite${density}.${ext}`,
    })),
  );

  const fonts = fontStacks(style).flatMap((stack) =>
    GLYPH_RANGES.map((range) => ({
      url: style.glyphs.replace('{fontstack}', encodeURIComponent(stack)).replace('{range}', range),
      path: `fonts/${stack}/${range}.pbf`,
    })),
  );

  return [...tiles, ...sprite, ...fonts];
}

/** The same style, reading its map file, sprite and fonts from the folder at `dirUri`. */
export function localBasemapStyle(style: BasemapStyle, dirUri: string): BasemapStyle {
  const sources = Object.fromEntries(
    Object.entries(style.sources).map(([id, source]) => [
      id,
      typeof source.url === 'string'
        ? { ...source, url: `${PMTILES}${dirUri}${tilesPath(id)}` }
        : source,
    ]),
  );

  return {
    ...style,
    sources,
    sprite: `${dirUri}sprites/sprite`,
    glyphs: `${dirUri}fonts/{fontstack}/{range}.pbf`,
  };
}
