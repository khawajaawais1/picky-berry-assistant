import {
  formatQuietHours,
  parseQuietHoursKey,
  quietHoursKey,
  quietHoursOptions,
} from '../quiet-hours';

describe('quiet-hours domain helpers', () => {
  it('formats a window with zero-padded 24h hours and formats null as the off label', () => {
    expect(formatQuietHours({ startHour: 21, endHour: 7 }, 'Off')).toBe('21:00–07:00');
    expect(formatQuietHours({ startHour: 9, endHour: 17 }, 'Off')).toBe('09:00–17:00');
    expect(formatQuietHours(null, 'Off')).toBe('Off');
  });

  it('round-trips quiet-hours keys', () => {
    expect(parseQuietHoursKey(quietHoursKey(null))).toBeNull();
    expect(parseQuietHoursKey(quietHoursKey({ startHour: 22, endHour: 8 }))).toEqual({
      startHour: 22,
      endHour: 8,
    });
  });

  it('includes a custom account window alongside presets without duplicating presets', () => {
    const presetOptions = quietHoursOptions({ startHour: 21, endHour: 7 }, 'Off');
    expect(presetOptions.map((option) => option.label)).toEqual([
      'Off',
      '21:00–07:00',
      '22:00–07:00',
      '22:00–08:00',
      '23:00–07:00',
    ]);

    const customOptions = quietHoursOptions({ startHour: 20, endHour: 6 }, 'Off');
    expect(customOptions.map((option) => option.label)).toContain('20:00–06:00');
  });
});
