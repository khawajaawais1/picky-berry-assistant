import { formatAverageRating, formatStay } from '../analytics-insights';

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
