import { readPhotoQueue } from '../photo-queue/photo-queue';
import { readReportQueue } from '../report-queue';
import { readVisitOutbox } from '../visit-outbox';

import type { SyncTaskName } from './sync-coordinator';

/** How many entries each queue still holds on this phone. */
export type WaitingCounts = Record<SyncTaskName, number>;

/** Counts what is waiting to be sent, queue by queue. Reads only; nothing is changed. */
export async function readWaitingCounts(): Promise<WaitingCounts> {
  const [visits, photos, reports] = await Promise.all([
    readVisitOutbox(),
    readPhotoQueue(),
    readReportQueue(),
  ]);
  return { visits: visits.length, photos: photos.length, reports: reports.length };
}
