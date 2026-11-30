import { createOfflineBasemap, type BasemapFileSystem } from '../offline-basemap';

const ROOT = 'file:///app/files/';
const TILES = 'https://example.org/basemap/jyvaskyla-pilot.pmtiles';
const ASSETS = 'https://assets.example.org/basemaps-assets';

const STYLE = {
  version: 8,
  sources: { protomaps: { type: 'vector', url: `pmtiles://${TILES}` } },
  sprite: `${ASSETS}/sprites/v4/light`,
  glyphs: `${ASSETS}/fonts/{fontstack}/{range}.pbf`,
  layers: [{ id: 'labels', type: 'symbol', layout: { 'text-font': ['Noto Sans Regular'] } }],
};

/** A phone's file system in memory: what the service writes is what it can read back. */
function memoryFileSystem({ failOn }: { failOn?: string } = {}) {
  const files = new Map<string, string>();
  const downloaded: string[] = [];
  const fs: BasemapFileSystem = {
    root: ROOT,
    exists: async (uri) => [...files.keys()].some((path) => path === uri || path.startsWith(uri)),
    size: async (uri) => files.get(uri)?.length ?? 0,
    makeDirectory: async () => {},
    download: async (url, to) => {
      if (failOn !== undefined && url.includes(failOn)) throw new Error('HTTP 404');
      downloaded.push(url);
      files.set(to, url === TILES ? 'x'.repeat(1000) : 'xx');
    },
    read: async (uri) => {
      const text = files.get(uri);
      if (text === undefined) throw new Error(`no file at ${uri}`);
      return text;
    },
    write: async (uri, text) => {
      files.set(uri, text);
    },
    remove: async (uri) => {
      for (const path of [...files.keys()]) if (path.startsWith(uri)) files.delete(path);
    },
    move: async (from, to) => {
      for (const [path, text] of [...files.entries()]) {
        if (path.startsWith(from)) {
          files.delete(path);
          files.set(to + path.slice(from.length), text);
        }
      }
    },
  };
  return { downloaded, files, fs };
}

function basemap(fs: BasemapFileSystem, style: unknown = STYLE) {
  return createOfflineBasemap({
    fs,
    fetchStyle: async () => style,
    now: () => new Date('2026-12-01T09:00:00.000Z'),
  });
}

describe('the offline map', () => {
  it('is unknown until it has looked, then none on a phone that never downloaded one', async () => {
    const offline = basemap(memoryFileSystem().fs);

    expect(offline.getState()).toEqual({ status: 'unknown' });
    await offline.load();

    expect(offline.getState()).toEqual({ status: 'none' });
  });

  it('downloads the map file, the sprite and the fonts, and is then drawn from the phone', async () => {
    const { downloaded, fs } = memoryFileSystem();
    const offline = basemap(fs);

    await offline.download();

    expect(downloaded).toContain(TILES);
    expect(downloaded).toContain(`${ASSETS}/sprites/v4/light@2x.png`);
    expect(downloaded).toContain(`${ASSETS}/fonts/Noto%20Sans%20Regular/0-255.pbf`);
    const state = offline.getState();
    expect(state).toMatchObject({ status: 'ready', downloadedAt: '2026-12-01T09:00:00.000Z' });
    if (state.status !== 'ready') throw new Error('not ready');
    expect(state.style.sources.protomaps.url).toBe(
      `pmtiles://${ROOT}basemap/current/tiles/protomaps.pmtiles`,
    );
    expect(state.bytes).toBeGreaterThan(1000);
  });

  it('reports its progress file by file while it downloads', async () => {
    const offline = basemap(memoryFileSystem().fs);
    const seen: string[] = [];
    offline.subscribe(() => {
      const state = offline.getState();
      if (state.status === 'downloading') seen.push(`${state.done}/${state.total}`);
    });

    await offline.download();

    // First the tap's answer, before the style has said how many files there are; then 0 of them,
    // and every file after that.
    expect(seen[0]).toBe('0/0');
    expect(seen[1]).toMatch(/^0\/[1-9]\d*$/);
    const total = Number(seen[1]?.split('/')[1]);
    expect(seen.at(-1)).toBe(`${total}/${total}`);
    expect(seen).toHaveLength(total + 2);
  });

  it('says it is downloading the moment it starts, before the style has answered', async () => {
    let answer: (style: unknown) => void = () => {};
    const answered = new Promise<unknown>((resolve) => (answer = resolve));
    const offline = createOfflineBasemap({ fs: memoryFileSystem().fs, fetchStyle: () => answered });

    const done = offline.download();

    expect(offline.getState()).toEqual({ status: 'downloading', done: 0, total: 0 });
    answer(STYLE);
    await done;
    expect(offline.getState()).toMatchObject({ status: 'ready' });
  });

  it('is still there on the next launch, without asking the network', async () => {
    const { fs } = memoryFileSystem();
    await basemap(fs).download();

    const relaunched = createOfflineBasemap({
      fs,
      fetchStyle: async () => {
        throw new Error('no connection');
      },
    });
    await relaunched.load();

    expect(relaunched.getState()).toMatchObject({
      status: 'ready',
      downloadedAt: '2026-12-01T09:00:00.000Z',
    });
  });

  it('keeps nothing half-downloaded when a file fails, and says so', async () => {
    const { files, fs } = memoryFileSystem({ failOn: 'sprites' });
    const offline = basemap(fs);

    await offline.download();

    expect(offline.getState()).toEqual({ status: 'failed' });
    expect([...files.keys()]).toEqual([]);
    await offline.load();
    expect(offline.getState()).toEqual({ status: 'none' });
  });

  it('refuses a style it could not keep offline, and downloads nothing', async () => {
    const { downloaded, fs } = memoryFileSystem();
    const offline = basemap(fs, { ...STYLE, sprite: 'http://insecure.example.org/sprite' });

    await offline.download();

    expect(offline.getState()).toEqual({ status: 'failed' });
    expect(downloaded).toEqual([]);
  });

  it('reads a saved map it cannot understand as no map, never as a broken one', async () => {
    const { files, fs } = memoryFileSystem();
    files.set(`${ROOT}basemap/current/manifest.json`, '{"version": 1, "bytes": "lots"}');
    const offline = basemap(fs);

    await offline.load();

    expect(offline.getState()).toEqual({ status: 'none' });
  });

  it('reads as no map when the phone’s storage cannot even be asked', async () => {
    const { fs } = memoryFileSystem();
    const offline = basemap({
      ...fs,
      exists: async () => {
        throw new Error('storage unavailable');
      },
    });

    await expect(offline.load()).resolves.toBeUndefined();

    expect(offline.getState()).toEqual({ status: 'none' });
  });

  it('deletes the map from the phone when asked', async () => {
    const { files, fs } = memoryFileSystem();
    const offline = basemap(fs);
    await offline.download();

    await offline.remove();

    expect(offline.getState()).toEqual({ status: 'none' });
    expect([...files.keys()]).toEqual([]);
  });

  it('runs one download at a time', async () => {
    const { downloaded, fs } = memoryFileSystem();
    const offline = basemap(fs);

    await Promise.all([offline.download(), offline.download()]);

    expect(downloaded.filter((url) => url === TILES)).toHaveLength(1);
  });
});
