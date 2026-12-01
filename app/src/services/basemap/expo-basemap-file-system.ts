import * as FileSystem from 'expo-file-system/legacy';

import type { BasemapFileSystem } from './offline-basemap';

/**
 * The offline map's files in the app's own documents folder, through `expo-file-system`. The
 * documents folder, not the cache: the system may clear a cache when space runs low, and a map
 * that vanishes in the forest is the failure this feature exists to prevent.
 */
export const expoBasemapFileSystem: BasemapFileSystem = {
  root: FileSystem.documentDirectory ?? '',

  async exists(uri) {
    return (await FileSystem.getInfoAsync(uri)).exists;
  },

  async size(uri) {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && !info.isDirectory ? info.size : 0;
  },

  makeDirectory: (uri) => FileSystem.makeDirectoryAsync(uri, { intermediates: true }),

  async download(url, toUri) {
    // `downloadAsync` resolves on any answer, and writes an error page into the file as if it
    // were the file: the status is the only sign it was not.
    const result = await FileSystem.downloadAsync(url, toUri);
    if (result.status < 200 || result.status >= 300) {
      await FileSystem.deleteAsync(toUri, { idempotent: true });
      throw new Error(`The server answered HTTP ${result.status} for a map file`);
    }
  },

  read: (uri) => FileSystem.readAsStringAsync(uri),
  write: (uri, text) => FileSystem.writeAsStringAsync(uri, text),
  remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
  move: (fromUri, toUri) => FileSystem.moveAsync({ from: fromUri, to: toUri }),
};
