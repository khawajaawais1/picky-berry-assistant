import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import {
  REPORT_QUEUE_STORAGE_KEY,
  clearReportQueue,
  enqueueReport,
  readReportQueue,
  removeQueuedReport,
  type VisitReport,
} from '../report-queue';

/**
 * The report queue on a phone, where the durable SQLite outbox owns report storage (feature 6.9).
 *
 * `expo-sqlite` cannot load under Jest, so the other report-queue tests always take the
 * AsyncStorage fallback, where writing and reading agree. Here the outbox is an in-memory stand-in
 * with the same contract, so the native path is exercised: what a phone saves must be what it
 * reads back, lists and sends.
 */
const mockRows: VisitReport[] = [];

jest.mock('@/services/report-outbox', () => ({
  openReportDatabase: () => ({}),
  readReportOutbox: async () =>
    [...mockRows].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
  enqueueReportOutbox: async (_db: unknown, report: VisitReport) => {
    if (!mockRows.some((row) => row.clientId === report.clientId)) {
      mockRows.push({ ...report, clientId: report.clientId ?? 'generated-id' });
    }
    return [...mockRows];
  },
  removeQueuedReportOutbox: async (_db: unknown, clientId: string) => {
    const index = mockRows.findIndex((row) => row.clientId === clientId);
    if (index >= 0) mockRows.splice(index, 1);
    return [...mockRows];
  },
  clearReportOutbox: async () => {
    mockRows.splice(0, mockRows.length);
  },
}));

const REPORT: VisitReport = {
  amountText: '1.3 kg',
  clientId: '5f0c1a52-6f2b-4c55-9c31-000000000001',
  minutes: 52,
  recordedAt: '2026-08-28T10:55:00.000Z',
  speciesId: 'lingonberry',
  yieldRating: 4,
  zoneId: 'zone-14',
  zoneName: 'Laajavuori 14',
};

/** A report a build from before the SQLite outbox left in AsyncStorage. */
const LEGACY: VisitReport = {
  ...REPORT,
  clientId: '5f0c1a52-6f2b-4c55-9c31-000000000002',
  recordedAt: '2026-08-27T09:00:00.000Z',
  zoneId: 'zone-9',
  zoneName: 'Laajavuori 9',
};

beforeEach(async () => {
  mockRows.splice(0, mockRows.length);
  await AsyncStorage.clear();
});

describe('the report queue on a phone', () => {
  it('runs as a phone, not as the web build', () => {
    expect(Platform.OS).not.toBe('web');
  });

  it('reads back a report it saved in the phone’s database', async () => {
    await enqueueReport(REPORT);

    // The phone's database took it, not the web fallback.
    expect(mockRows).toEqual([REPORT]);
    expect(await AsyncStorage.getItem(REPORT_QUEUE_STORAGE_KEY)).toBeNull();
    expect(await readReportQueue()).toEqual([REPORT]);
  });

  it('still reads reports an older build left in AsyncStorage, oldest first', async () => {
    await AsyncStorage.setItem(REPORT_QUEUE_STORAGE_KEY, JSON.stringify([LEGACY]));
    await enqueueReport(REPORT);

    expect((await readReportQueue()).map((report) => report.clientId)).toEqual([
      LEGACY.clientId,
      REPORT.clientId,
    ]);
  });

  it('takes a sent report off whichever store holds it', async () => {
    await AsyncStorage.setItem(REPORT_QUEUE_STORAGE_KEY, JSON.stringify([LEGACY]));
    await enqueueReport(REPORT);

    await removeQueuedReport(LEGACY.clientId as string);
    await removeQueuedReport(REPORT.clientId as string);

    expect(await readReportQueue()).toEqual([]);
  });

  it('empties both stores when the picker signs out', async () => {
    await AsyncStorage.setItem(REPORT_QUEUE_STORAGE_KEY, JSON.stringify([LEGACY]));
    await enqueueReport(REPORT);

    await clearReportQueue();

    expect(await readReportQueue()).toEqual([]);
  });
});
