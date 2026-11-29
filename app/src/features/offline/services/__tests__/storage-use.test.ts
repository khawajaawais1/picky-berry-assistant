import AsyncStorage from '@react-native-async-storage/async-storage';

import { enqueuePhoto } from '@/services/photo-queue/photo-queue';

import { measureStorageUse } from '../storage-use';

const CACHE_KEY = 'picky.zones-cache.v1';

function photo(id: string, uri: string) {
  return {
    photoId: `4cd7a7d4-e6da-4d4c-bdbf-00000000000${id}`,
    submissionId: '4cd7a7d4-e6da-4d4c-bdbf-000000000009',
    uri,
    name: 'photo.jpg',
    type: 'image/jpeg',
    queuedAt: '2026-08-28T10:55:00.000Z',
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('what the offline data takes on this phone', () => {
  it('is nothing when nothing is saved', async () => {
    const fileSize = jest.fn(async () => 0);

    expect(await measureStorageUse({ fileSize, zoneCacheKey: CACHE_KEY })).toEqual({
      photosBytes: 0,
      zoneScoresBytes: 0,
    });
    expect(fileSize).not.toHaveBeenCalled();
  });

  it('adds up the files of the photos waiting to be analysed', async () => {
    await enqueuePhoto(photo('1', 'file:///cache/a.jpg'));
    await enqueuePhoto(photo('2', 'file:///cache/b.jpg'));
    const sizes: Record<string, number> = {
      'file:///cache/a.jpg': 1_000_000,
      'file:///cache/b.jpg': 250_000,
    };

    const use = await measureStorageUse({
      fileSize: async (uri) => sizes[uri] ?? 0,
      zoneCacheKey: CACHE_KEY,
    });

    expect(use.photosBytes).toBe(1_250_000);
  });

  it('counts the saved zone scores in bytes, not characters', async () => {
    await AsyncStorage.setItem(CACHE_KEY, '{"name":"Ä"}');

    const use = await measureStorageUse({ fileSize: async () => 0, zoneCacheKey: CACHE_KEY });

    expect(use.zoneScoresBytes).toBe(13);
  });
});
