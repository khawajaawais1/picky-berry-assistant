import {
  BasemapStyleError,
  GLYPH_RANGES,
  localBasemapStyle,
  offlineBasemapFiles,
  parseBasemapStyle,
} from '../basemap-style';

const TILES = 'https://example.org/basemap/jyvaskyla-pilot.pmtiles';
const ASSETS = 'https://assets.example.org/basemaps-assets';

/** The shape of the team's pilot style (Protomaps light), cut down to what the rules read. */
function style(overrides: Record<string, unknown> = {}) {
  return {
    version: 8,
    sources: {
      protomaps: { type: 'vector', url: `pmtiles://${TILES}`, attribution: '© OpenStreetMap' },
    },
    sprite: `${ASSETS}/sprites/v4/light`,
    glyphs: `${ASSETS}/fonts/{fontstack}/{range}.pbf`,
    layers: [
      { id: 'water', type: 'fill', source: 'protomaps', 'source-layer': 'water' },
      { id: 'roads_labels', type: 'symbol', layout: { 'text-font': ['Noto Sans Regular'] } },
      {
        id: 'places',
        type: 'symbol',
        layout: {
          'text-font': [
            'case',
            ['<=', ['get', 'min_zoom'], 5],
            ['literal', ['Noto Sans Medium']],
            ['literal', ['Noto Sans Regular']],
          ],
        },
      },
    ],
    ...overrides,
  };
}

describe('reading the basemap style', () => {
  it('accepts the team’s pilot style', () => {
    expect(parseBasemapStyle(style()).sources).toEqual(style().sources);
  });

  it.each([
    ['not an object', 'style.json'],
    ['another style version', style({ version: 7 })],
    ['no layers', style({ layers: undefined })],
    ['a sprite that is not one https address', style({ sprite: [{ id: 'a', url: 'x' }] })],
    ['a sprite over plain http', style({ sprite: 'http://assets.example.org/sprites/light' })],
    ['glyphs with no font stack in the address', style({ glyphs: `${ASSETS}/fonts/{range}.pbf` })],
    [
      'a source the phone could not keep (plain tiles from a server)',
      style({ sources: { osm: { type: 'vector', url: 'https://tiles.example.org/osm.json' } } }),
    ],
    [
      'map tiles over plain http',
      style({
        sources: { protomaps: { type: 'vector', url: 'pmtiles://http://example.org/a.pmtiles' } },
      }),
    ],
  ])('refuses %s', (_why, value) => {
    expect(() => parseBasemapStyle(value)).toThrow(BasemapStyleError);
  });
});

describe('what an offline map downloads', () => {
  it('is the map file, the sprite at both densities, and each font’s character ranges', () => {
    const files = offlineBasemapFiles(parseBasemapStyle(style()));

    expect(files).toContainEqual({ url: TILES, path: 'tiles/protomaps.pmtiles' });
    for (const variant of ['', '@2x']) {
      for (const ext of ['json', 'png']) {
        expect(files).toContainEqual({
          url: `${ASSETS}/sprites/v4/light${variant}.${ext}`,
          path: `sprites/sprite${variant}.${ext}`,
        });
      }
    }
    for (const font of ['Noto Sans Regular', 'Noto Sans Medium']) {
      for (const range of GLYPH_RANGES) {
        expect(files).toContainEqual({
          url: `${ASSETS}/fonts/${encodeURIComponent(font)}/${range}.pbf`,
          path: `fonts/${font}/${range}.pbf`,
        });
      }
    }
    expect(files).toHaveLength(1 + 4 + 2 * GLYPH_RANGES.length);
  });

  it('covers the characters Finnish and Swedish place names are written in', () => {
    // Basic Latin and Latin-1 (ä, ö, å), Latin Extended-A, and punctuation such as “–”.
    expect(GLYPH_RANGES).toEqual(expect.arrayContaining(['0-255', '256-511', '8192-8447']));
  });
});

describe('the style an offline map is drawn with', () => {
  const dir = 'file:///data/user/0/fi.picky.app/files/basemap/current/';

  it('reads the map file, the sprite and the fonts from the phone', () => {
    const local = localBasemapStyle(parseBasemapStyle(style()), dir);

    expect(local.sources.protomaps).toEqual({
      type: 'vector',
      url: `pmtiles://${dir}tiles/protomaps.pmtiles`,
      attribution: '© OpenStreetMap',
    });
    expect(local.sprite).toBe(`${dir}sprites/sprite`);
    expect(local.glyphs).toBe(`${dir}fonts/{fontstack}/{range}.pbf`);
  });

  it('keeps the layers as they are drawn online, and leaves the downloaded style unchanged', () => {
    const remote = parseBasemapStyle(style());

    const local = localBasemapStyle(remote, dir);

    expect(local.layers).toEqual(remote.layers);
    expect(remote.sprite).toBe(`${ASSETS}/sprites/v4/light`);
  });
});
