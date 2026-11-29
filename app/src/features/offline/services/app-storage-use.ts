import * as FileSystem from 'expo-file-system/legacy';

import { ZONES_QUERY_CACHE_KEY } from '@/features/discover';

import { measureStorageUse, type StorageUse } from './storage-use';

/** A file's size on this phone; a file that is already gone takes no room. */
async function fileSize(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists ? info.size : 0;
}

/** The app's measurement for frame 13's storage card: the device's files and the map's cache. */
export const appMeasureStorageUse = (): Promise<StorageUse> =>
  measureStorageUse({ fileSize, zoneCacheKey: ZONES_QUERY_CACHE_KEY });
