import AsyncStorage from '@react-native-async-storage/async-storage';

import { readPhotoQueue } from '@/services/photo-queue';

/**
 * How much room the app's offline data takes on this phone (frame 13's storage line, feature 6.9):
 * the photos waiting to be analysed, which are files in the app's cache, and the zone scores kept
 * for the map, which are one stored value. Reports and visits are a few hundred bytes each and are
 * not counted. Measuring reads only; nothing is changed or sent.
 */
export type StorageUse = {
  photosBytes: number;
  zoneScoresBytes: number;
};

export type MeasureStorageUseOptions = {
  /** A file's size in bytes; a file that is gone is 0. */
  fileSize: (uri: string) => Promise<number>;
  /** The stored key the map's zone scores live under. */
  zoneCacheKey: string;
};

export async function measureStorageUse({
  fileSize,
  zoneCacheKey,
}: MeasureStorageUseOptions): Promise<StorageUse> {
  const photos = await readPhotoQueue();
  const sizes = await Promise.all(photos.map((photo) => fileSize(photo.uri)));
  const cache = await AsyncStorage.getItem(zoneCacheKey);

  return {
    photosBytes: sizes.reduce((total, size) => total + size, 0),
    zoneScoresBytes: cache === null ? 0 : new TextEncoder().encode(cache).length,
  };
}
