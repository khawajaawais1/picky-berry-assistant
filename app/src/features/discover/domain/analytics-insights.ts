import type { Locale } from '@/services/i18n';

import { formatDecimal } from './season-insights';

/**
 * A stay as a picker reads it: whole minutes under an hour ("45 min"), hours and minutes above
 * ("2 h 5 min", "2 h"), and a dash when the API had no figure. Rounded before it is split, so a
 * stay of 59.7 minutes is "1 h" and never "60 min".
 */
export function formatStay(minutes: number | null): string {
  if (minutes === null) return '–';
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * A `YYYY-MM-DD` window day as a reader sees it ("1 Nov", "1.11."). The window's days are Helsinki
 * calendar days, not moments, so it is formatted in UTC: a local zone west of UTC would otherwise
 * shift the label a day back. A string that is not a calendar date is returned as it came, so a
 * broken answer still says something rather than nothing.
 */
export function formatDay(date: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return date;

  return new Intl.DateTimeFormat(locale === 'fi' ? 'fi-FI' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(value);
}

/** An average rating on the report's own 1–5 scale ("4.3 / 5"), or a dash when there is none. */
export function formatAverageRating(average: number | null, locale: Locale): string {
  return average === null ? '–' : `${formatDecimal(average, locale)} / 5`;
}

export type DailyBar = {
  value: number | null;
  height: number;
  hidden: boolean;
};

/**
 * Turns a window's day-by-day figures into bars: heights scaled to the
 * window's maximum, with days hidden for privacy (`null`) marked hidden
 * rather than drawn as zero.
 */
export function dailyBars(daily: readonly (number | null)[]): DailyBar[] {
  const numeric = daily.map((value) => (value === null ? 0 : value));
  const maximum = Math.max(0, ...numeric);
  return daily.map((value) => ({
    value,
    hidden: value === null,
    height: value === null || maximum === 0 ? 0 : (value as number) / maximum,
  }));
}
