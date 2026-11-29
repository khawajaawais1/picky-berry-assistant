import type { Locale } from '@/services/i18n';
import type { SyncPass, WaitingCounts } from '@/services/sync';

/**
 * What frame 13's sync centre may say about sending (feature 6.9), as a pure rule so it is tested
 * rather than embedded in the screen. It reads two facts the app really has: what each queue still
 * holds, and the last pass since the app started (kept in memory only, never stored).
 *
 * - `nothing-waiting` — no queue holds anything and no pass has run yet;
 * - `all-sent` — no queue holds anything after a pass, and when that pass ended;
 * - `waiting` — how many entries are still on the phone, and when a pass last tried them;
 * - `storage-failed` — the last pass could not read or write a queue, so nothing is claimed.
 */
export type SyncSummary =
  | { kind: 'nothing-waiting' }
  | { kind: 'all-sent'; at: string }
  | { kind: 'waiting'; total: number; lastTriedAt: string | null }
  | { kind: 'storage-failed' };

export function syncSummary(waiting: WaitingCounts, lastPass: SyncPass | null): SyncSummary {
  if (lastPass !== null && lastPass.failed.length > 0) return { kind: 'storage-failed' };

  const total = waiting.visits + waiting.photos + waiting.reports;
  if (total > 0) return { kind: 'waiting', total, lastTriedAt: lastPass?.finishedAt ?? null };

  return lastPass === null
    ? { kind: 'nothing-waiting' }
    : { kind: 'all-sent', at: lastPass.finishedAt };
}

const ENGLISH_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * When a pass ended, on the phone's own clock: the time alone on the same day (“09:05” / “9.05”),
 * the day with it otherwise (“27 Aug, 22:40” / “27.8. klo 22.40”). Finnish writes the time with a
 * full stop and without a leading zero on the hour.
 */
export function formatSyncTime(iso: string, locale: Locale, now: Date = new Date()): string {
  const at = new Date(iso);
  const minutes = String(at.getMinutes()).padStart(2, '0');
  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate();

  if (locale === 'fi') {
    const time = `${at.getHours()}.${minutes}`;
    return sameDay ? time : `${at.getDate()}.${at.getMonth() + 1}. klo ${time}`;
  }

  const time = `${String(at.getHours()).padStart(2, '0')}:${minutes}`;
  return sameDay ? time : `${at.getDate()} ${ENGLISH_MONTHS[at.getMonth()]}, ${time}`;
}

const UNITS: Record<Locale, readonly [string, string, string]> = {
  en: ['KB', 'MB', 'GB'],
  fi: ['kt', 'Mt', 'Gt'],
};

/**
 * A number of bytes in the unit that keeps it short: whole kilobytes below a megabyte, one decimal
 * above, with each language's decimal mark. Anything above zero is at least “1 KB”, so a saved
 * file never reads as taking no room.
 */
export function formatStorageSize(bytes: number, locale: Locale): string {
  const [kb, mb, gb] = UNITS[locale];
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    const whole = bytes > 0 ? Math.max(1, Math.round(kilobytes)) : 0;
    return `${whole} ${kb}`;
  }

  const megabytes = kilobytes / 1024;
  const [value, unit] = megabytes < 1024 ? [megabytes, mb] : [megabytes / 1024, gb];
  const text = value.toFixed(1);
  return `${locale === 'fi' ? text.replace('.', ',') : text} ${unit}`;
}
