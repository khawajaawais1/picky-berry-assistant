import type { QuietHours } from '@/features/privacy';

/**
 * Per-user quiet-hours presets offered on the Alert preferences screen (feature 6.7).
 * `null` disables quiet hours so push alerts are delivered at any hour.
 */
export const QUIET_HOURS_PRESETS: readonly QuietHours[] = [
  null,
  { startHour: 21, endHour: 7 },
  { startHour: 22, endHour: 7 },
  { startHour: 22, endHour: 8 },
  { startHour: 23, endHour: 7 },
];

function padHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function formatQuietHours(quietHours: QuietHours, offLabel: string): string {
  if (quietHours === null) return offLabel;
  return `${padHour(quietHours.startHour)}–${padHour(quietHours.endHour)}`;
}

export function quietHoursKey(quietHours: QuietHours): string {
  if (quietHours === null) return 'off';
  return `${quietHours.startHour}-${quietHours.endHour}`;
}

export function parseQuietHoursKey(key: string): QuietHours {
  if (key === 'off') return null;
  const [start, end] = key.split('-').map(Number);
  return { startHour: start ?? 21, endHour: end ?? 7 };
}

/**
 * The preset list plus the account's current value when it is not one of the presets, so a custom
 * window stored on the server is always shown as chosen.
 */
export function quietHoursOptions(
  current: QuietHours,
  offLabel: string,
): { label: string; value: string }[] {
  const currentKey = quietHoursKey(current);
  const items = QUIET_HOURS_PRESETS.some((preset) => quietHoursKey(preset) === currentKey)
    ? QUIET_HOURS_PRESETS
    : [...QUIET_HOURS_PRESETS, current];

  return items.map((item) => ({
    label: formatQuietHours(item, offLabel),
    value: quietHoursKey(item),
  }));
}
