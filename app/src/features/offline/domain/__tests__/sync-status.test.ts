import { formatStorageSize, formatSyncTime, syncSummary } from '../sync-status';

const NOTHING = { visits: 0, photos: 0, reports: 0 };

/** An instant on this machine's own clock, so the tests hold in any time zone. */
function local(month: number, day: number, hours: number, minutes: number): string {
  return new Date(2026, month - 1, day, hours, minutes).toISOString();
}

describe('the sync summary', () => {
  it('has nothing to say before the first pass, when nothing is waiting', () => {
    expect(syncSummary(NOTHING, null)).toEqual({ kind: 'nothing-waiting' });
  });

  it('says everything is sent, and when, after a pass that left nothing waiting', () => {
    const at = local(8, 28, 10, 55);

    expect(syncSummary(NOTHING, { failed: [], finishedAt: at })).toEqual({
      kind: 'all-sent',
      at,
    });
  });

  it('counts what is still waiting across the queues, with the last try', () => {
    const at = local(8, 28, 10, 55);

    expect(
      syncSummary({ visits: 1, photos: 2, reports: 3 }, { failed: [], finishedAt: at }),
    ).toEqual({ kind: 'waiting', total: 6, lastTriedAt: at });
  });

  it('has no last try to name when no pass has run yet', () => {
    expect(syncSummary({ visits: 1, photos: 0, reports: 0 }, null)).toEqual({
      kind: 'waiting',
      total: 1,
      lastTriedAt: null,
    });
  });

  it('never calls the queues sent when the last pass could not read one of them', () => {
    expect(syncSummary(NOTHING, { failed: ['reports'], finishedAt: local(8, 28, 10, 55) })).toEqual(
      { kind: 'storage-failed' },
    );
  });
});

describe('the time of a sync', () => {
  const now = new Date(2026, 7, 28, 18, 0);

  it('is the clock time alone on the same day, in each language’s own form', () => {
    expect(formatSyncTime(local(8, 28, 9, 5), 'en', now)).toBe('09:05');
    expect(formatSyncTime(local(8, 28, 9, 5), 'fi', now)).toBe('9.05');
  });

  it('carries the day when it was another day', () => {
    expect(formatSyncTime(local(8, 27, 22, 40), 'en', now)).toBe('27 Aug, 22:40');
    expect(formatSyncTime(local(8, 27, 22, 40), 'fi', now)).toBe('27.8. klo 22.40');
  });
});

describe('a storage size', () => {
  it('is written in the unit that keeps it short, with each language’s decimal mark', () => {
    expect(formatStorageSize(0, 'en')).toBe('0 KB');
    expect(formatStorageSize(512, 'en')).toBe('1 KB');
    expect(formatStorageSize(84 * 1024, 'en')).toBe('84 KB');
    expect(formatStorageSize(3.14 * 1024 * 1024, 'en')).toBe('3.1 MB');
    expect(formatStorageSize(3.14 * 1024 * 1024, 'fi')).toBe('3,1 Mt');
    expect(formatStorageSize(84 * 1024, 'fi')).toBe('84 kt');
  });
});
