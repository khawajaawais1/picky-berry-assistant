/**
 * How an administrator's verdict moves a reporter's trust (ADR 0012). The amounts are fixed, so
 * changing them is a code review, not a console action.
 */
export const TRUST_VERDICT_DELTAS = { confirm: 0.05, reject: -0.1 } as const;

export type TrustVerdict = keyof typeof TRUST_VERDICT_DELTAS;

export const MIN_TRUST_REASON_LENGTH = 10;

/** Trust is a probability-like weight: always within 0 to 1, and rounded so noise cannot build up. */
export function clampTrust(value: number): number {
  const bounded = Math.min(1, Math.max(0, value));
  return Math.round(bounded * 1000) / 1000;
}

export function trustAfterVerdict(
  current: number,
  verdict: TrustVerdict,
): number {
  return clampTrust(current + TRUST_VERDICT_DELTAS[verdict]);
}
