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

/** An average rating on the report's own 1–5 scale ("4.3 / 5"), or a dash when there is none. */
export function formatAverageRating(average: number | null, locale: Locale): string {
  return average === null ? '–' : `${formatDecimal(average, locale)} / 5`;
}
