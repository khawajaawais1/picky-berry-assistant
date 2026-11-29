import {
  clampTrust,
  TRUST_VERDICT_DELTAS,
  trustAfterVerdict,
} from './trust-policy';

describe('trust policy', () => {
  it('raises trust on confirm and lowers it on reject, by fixed amounts', () => {
    expect(TRUST_VERDICT_DELTAS).toEqual({ confirm: 0.05, reject: -0.1 });
    expect(trustAfterVerdict(0.5, 'confirm')).toBe(0.55);
    expect(trustAfterVerdict(0.5, 'reject')).toBe(0.4);
  });

  it('never leaves the 0 to 1 range', () => {
    expect(trustAfterVerdict(0.98, 'confirm')).toBe(1);
    expect(trustAfterVerdict(0.05, 'reject')).toBe(0);
    expect(clampTrust(-3)).toBe(0);
    expect(clampTrust(7)).toBe(1);
  });

  it('does not accumulate floating point noise', () => {
    expect(trustAfterVerdict(0.7, 'confirm')).toBe(0.75);
    expect(trustAfterVerdict(0.3, 'reject')).toBe(0.2);
  });
});
