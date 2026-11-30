import {
  localBasemapStyle,
  offlineBasemapFiles,
  parseBasemapStyle,
  type BasemapStyle,
} from './basemap-style';

/**
 * The offline map on this phone (feature 6.9, ADR-075): download it, keep it, read it back on
 * launch, delete it. Plain module, deliberately: no React; the file system and the network are
 * handed in, so the rules are tested without either.
 *
 * A download goes to a folder of its own and replaces the kept map only once every file has
 * arrived, so a phone never draws half a map; a failed one leaves nothing behind.
 *
 * The four questions AGENTS.md §11 asks of a stored field: it holds **no personal data** — the
 * map of the pilot area, the same for everyone, and when it was downloaded. Only this app on
 * this phone reads it; screen 13 shows it and its size; it is not corrected, only downloaded
 * again; it is deleted from screen 13 and with the app. Signing out leaves it, like the zone
 * cache, because it says nothing about the picker.
 */

/** The file system the offline map needs. URIs are `file://` addresses; folders end in `/`. */
export type BasemapFileSystem = {
  /** The app's own folder, ending in `/`. */
  root: string;
  exists(uri: string): Promise<boolean>;
  /** A file's size in bytes; a file that is not there is 0. */
  size(uri: string): Promise<number>;
  /** Makes a folder and every folder above it. */
  makeDirectory(uri: string): Promise<void>;
  /** Downloads `url` to `toUri`; rejects when the server does not answer with the file. */
  download(url: string, toUri: string): Promise<void>;
  read(uri: string): Promise<string>;
  write(uri: string, text: string): Promise<void>;
  /** Removes a file or a folder with everything in it; nothing there is not an error. */
  remove(uri: string): Promise<void>;
  move(fromUri: string, toUri: string): Promise<void>;
};

export type OfflineBasemapState =
  | { status: 'unknown' }
  | { status: 'none' }
  | { status: 'downloading'; done: number; total: number }
  | { status: 'ready'; style: BasemapStyle; bytes: number; downloadedAt: string }
  | { status: 'failed' };

export type OfflineBasemap = {
  getState(): OfflineBasemapState;
  subscribe(listener: () => void): () => void;
  /** Reads the kept map, if there is one. Asks nothing of the network. */
  load(): Promise<void>;
  /** Downloads the map. A download already running is joined, not started again. */
  download(): Promise<void>;
  /** Deletes the kept map. */
  remove(): Promise<void>;
};

export type OfflineBasemapOptions = {
  fs: BasemapFileSystem;
  /** The basemap's style, as the server answers it. */
  fetchStyle: () => Promise<unknown>;
  now?: () => Date;
};

type Manifest = { version: 1; bytes: number; downloadedAt: string };

function parseManifest(text: string): Manifest | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const manifest = value as Record<string, unknown>;
  if (manifest.version !== 1) return null;
  if (typeof manifest.bytes !== 'number' || !Number.isFinite(manifest.bytes)) return null;
  if (
    typeof manifest.downloadedAt !== 'string' ||
    Number.isNaN(Date.parse(manifest.downloadedAt))
  ) {
    return null;
  }
  return { version: 1, bytes: manifest.bytes, downloadedAt: manifest.downloadedAt };
}

/** The last folder in a path: `fonts/Noto Sans Regular/0-255.pbf` → `fonts/Noto Sans Regular/`. */
function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/') + 1);
}

export function createOfflineBasemap({
  fs,
  fetchStyle,
  now = () => new Date(),
}: OfflineBasemapOptions): OfflineBasemap {
  const dir = `${fs.root}basemap/`;
  const current = `${dir}current/`;
  const incoming = `${dir}incoming/`;
  const listeners = new Set<() => void>();
  let state: OfflineBasemapState = { status: 'unknown' };
  let downloading: Promise<void> | null = null;

  const set = (next: OfflineBasemapState) => {
    state = next;
    for (const listener of [...listeners]) listener();
  };

  /** The kept map, or null when there is none or it cannot be read. */
  async function readKept(): Promise<OfflineBasemapState> {
    try {
      if (!(await fs.exists(`${current}manifest.json`))) return { status: 'none' };
      const manifest = parseManifest(await fs.read(`${current}manifest.json`));
      if (manifest === null) return { status: 'none' };
      const style = parseLocalStyle(await fs.read(`${current}style.json`));
      return { status: 'ready', style, bytes: manifest.bytes, downloadedAt: manifest.downloadedAt };
    } catch {
      // A kept map that cannot be read is no map: the picker can download it again, and a
      // broken one must never be handed to the map.
      return { status: 'none' };
    }
  }

  async function fetchAndKeep(): Promise<void> {
    // Said before the first await, so the screen answers the tap at once: the file count is not
    // known until the style has answered.
    set({ status: 'downloading', done: 0, total: 0 });
    await fs.remove(incoming);
    try {
      const style = parseBasemapStyle(await fetchStyle());
      const files = offlineBasemapFiles(style);
      set({ status: 'downloading', done: 0, total: files.length });

      let bytes = 0;
      for (const [index, file] of files.entries()) {
        await fs.makeDirectory(`${incoming}${folderOf(file.path)}`);
        await fs.download(file.url, `${incoming}${file.path}`);
        bytes += await fs.size(`${incoming}${file.path}`);
        set({ status: 'downloading', done: index + 1, total: files.length });
      }

      const local = localBasemapStyle(style, current);
      const manifest: Manifest = { version: 1, bytes, downloadedAt: now().toISOString() };
      await fs.write(`${incoming}style.json`, JSON.stringify(local));
      await fs.write(`${incoming}manifest.json`, JSON.stringify(manifest));

      await fs.remove(current);
      await fs.move(incoming, current);
      set({ status: 'ready', style: local, bytes, downloadedAt: manifest.downloadedAt });
    } catch {
      // The network, the server or the style failed; the screen says so, and nothing half-kept
      // stays on the phone.
      await fs.remove(incoming);
      set({ status: 'failed' });
    }
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async load() {
      if (downloading) return;
      set(await readKept());
    },

    download() {
      downloading ??= fetchAndKeep().finally(() => {
        downloading = null;
      });
      return downloading;
    },

    async remove() {
      await fs.remove(current);
      set({ status: 'none' });
    },
  };
}

/** The kept style, which this module wrote itself; read strictly all the same. */
function parseLocalStyle(text: string): BasemapStyle {
  const value: unknown = JSON.parse(text);
  if (
    typeof value !== 'object' ||
    value === null ||
    (value as { version?: unknown }).version !== 8 ||
    !Array.isArray((value as { layers?: unknown }).layers)
  ) {
    throw new Error('the kept style is not a style');
  }
  return value as BasemapStyle;
}
