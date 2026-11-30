import { isVersionBelow, parseVersion } from '../version';

describe('parseVersion', () => {
  it('reads a three-part numeric version', () => {
    expect(parseVersion('0.5.2')).toEqual([0, 5, 2]);
    expect(parseVersion('12.0.30')).toEqual([12, 0, 30]);
  });

  it.each(['', '0.5', 'v0.5.2', '0.5.2-beta', '0.5.x', '-1.0.0', '1.0.0 '])(
    'rejects %p',
    (value) => {
      expect(parseVersion(value)).toBeNull();
    },
  );
});

describe('isVersionBelow', () => {
  it('blocks a build older than the minimum', () => {
    expect(isVersionBelow('0.5.1', '0.5.2')).toBe(true);
    expect(isVersionBelow('0.9.9', '1.0.0')).toBe(true);
  });

  it('allows the minimum build and anything newer', () => {
    expect(isVersionBelow('0.5.2', '0.5.2')).toBe(false);
    expect(isVersionBelow('0.5.10', '0.5.2')).toBe(false);
  });

  it('compares each part as a number, not as text', () => {
    expect(isVersionBelow('0.9.0', '0.10.0')).toBe(true);
    expect(isVersionBelow('0.10.0', '0.9.0')).toBe(false);
  });

  it('does not block when either version is unreadable', () => {
    expect(isVersionBelow('0.5.2', 'latest')).toBe(false);
    expect(isVersionBelow('nightly', '0.5.2')).toBe(false);
    expect(isVersionBelow('', '0.5.2')).toBe(false);
  });
});
