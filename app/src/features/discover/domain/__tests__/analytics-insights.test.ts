import { dailyBars, formatAverageRating, formatDay, formatStay } from '../analytics-insights';

describe('formatStay', () => {
  it('writes minutes under an hour as minutes', () => {
    expect(formatStay(45)).toBe('45 min');
    expect(formatStay(0)).toBe('0 min');
  });

  it('writes an hour or more as hours and minutes, dropping zero minutes', () => {
    expect(formatStay(125)).toBe('2 h 5 min');
    expect(formatStay(120)).toBe('2 h');
  });

  it('rounds to whole minutes, so a rounding never prints “60 min”', () => {
    expect(formatStay(44.6)).toBe('45 min');
    expect(formatStay(59.7)).toBe('1 h');
  });

  it('writes a dash when there is no figure', () => {
    expect(formatStay(null)).toBe('–');
  });
});

describe('dailyBars', () => {
  it('scales each day against the window’s busiest day', () => {
    expect(dailyBars([0, 2, 4]).map((bar) => bar.height)).toEqual([0, 0.5, 1]);
  });

  it('keeps every day of a quiet window visible, at zero height', () => {
    const bars = dailyBars([0, 0]);

    expect(bars.map((bar) => bar.hidden)).toEqual([false, false]);
    expect(bars.map((bar) => bar.height)).toEqual([0, 0]);
  });

  it('marks a privacy-hidden day hidden, with no height and no value', () => {
    const bars = dailyBars([4, null, 2]);

    expect(bars[1]).toEqual({ value: null, height: 0, hidden: true });
    // A hidden day is not a zero: it may not lower the scale of the days it is drawn beside.
    expect(bars[0]).toEqual({ value: 4, height: 1, hidden: false });
    expect(bars[2]).toEqual({ value: 2, height: 0.5, hidden: false });
  });

  it('marks the whole window hidden when the API suppressed every day', () => {
    expect(dailyBars([null, null])).toEqual([
      { value: null, height: 0, hidden: true },
      { value: null, height: 0, hidden: true },
    ]);
  });

  it('draws a single day at full height, and an empty window as no bars', () => {
    expect(dailyBars([3])).toEqual([{ value: 3, height: 1, hidden: false }]);
    expect(dailyBars([])).toEqual([]);
  });

  it('never scales against a negative figure', () => {
    // The API counts activity, so a negative day is a broken answer; it may not become a bar
    // taller than the days that are real.
    expect(dailyBars([-1, -2]).map((bar) => bar.height)).toEqual([0, 0]);
  });
});

describe('formatDay', () => {
  it('names the day in the reader’s short form', () => {
    expect(formatDay('2026-11-01', 'en')).toBe('1 Nov');
    expect(formatDay('2026-11-01', 'fi')).toBe('1.11.');
  });

  it('leaves a date it cannot read exactly as it came', () => {
    expect(formatDay('2026-13-01', 'en')).toBe('2026-13-01');
    expect(formatDay('yesterday', 'en')).toBe('yesterday');
  });
});

describe('formatAverageRating', () => {
  it('writes the average on the 1–5 scale in the locale’s decimal mark', () => {
    expect(formatAverageRating(4.25, 'en')).toBe('4.3 / 5');
    expect(formatAverageRating(4.25, 'fi')).toBe('4,3 / 5');
    expect(formatAverageRating(4, 'en')).toBe('4 / 5');
  });

  it('writes a dash when no report carried a rating', () => {
    expect(formatAverageRating(null, 'en')).toBe('–');
  });
});
