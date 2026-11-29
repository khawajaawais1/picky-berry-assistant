import AsyncStorage from '@react-native-async-storage/async-storage';

import { enqueuePhoto } from '@/services/photo-queue/photo-queue';
import { enqueueReport } from '@/services/report-queue';
import { addToVisitOutbox } from '@/services/visit-outbox';

import { readWaitingCounts } from '../waiting';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('what is waiting to be sent', () => {
  it('is nothing on a phone that has saved nothing', async () => {
    expect(await readWaitingCounts()).toEqual({ visits: 0, photos: 0, reports: 0 });
  });

  it('counts each queue on its own', async () => {
    await addToVisitOutbox({
      clientId: '4cd7a7d4-e6da-4d4c-bdbf-000000000001',
      zoneId: 'zone-14',
      startedAt: '2026-08-28T10:00:00.000Z',
      endedAt: '2026-08-28T10:52:00.000Z',
    });
    await enqueuePhoto({
      photoId: '4cd7a7d4-e6da-4d4c-bdbf-000000000002',
      submissionId: '4cd7a7d4-e6da-4d4c-bdbf-000000000003',
      uri: 'file:///cache/photo.jpg',
      name: 'photo.jpg',
      type: 'image/jpeg',
      queuedAt: '2026-08-28T10:55:00.000Z',
    });
    for (const minutes of [52, 30]) {
      await enqueueReport({
        amountText: '',
        minutes,
        recordedAt: '2026-08-28T10:55:00.000Z',
        speciesId: 'bilberry',
        yieldRating: 3,
        zoneId: 'zone-14',
      });
    }

    expect(await readWaitingCounts()).toEqual({ visits: 1, photos: 1, reports: 2 });
  });
});
