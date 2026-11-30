import { useCallback, useState } from 'react';
import { ApiError } from '../api/client';

export type AuditTargetFilterMode = 'unknown' | 'exact' | 'client';

let cachedMode: AuditTargetFilterMode = 'unknown';

/** The exact refusal NestJS gives for a property the older DTO does not declare. */
const UNKNOWN_TARGET_PROPERTY = /^(?:property )?target_id should not exist\.?$/i;

/** Test seam. The capability is otherwise discovered once per browser session. */
export function resetAuditTargetFilterMode(): void {
  cachedMode = 'unknown';
}

/**
 * An API built before the exact-target audit filter rejects `target_id` as an
 * unknown property (422 VALIDATION_ERROR) instead of ignoring it. Only that
 * exact answer selects the browser-side fallback: a validation error that
 * merely mentions the field (an invalid id, a forbidden value) stays an error,
 * so a broken deep link is never hidden behind the caveat.
 */
export function isUnsupportedTargetFilter(error: unknown): boolean {
  if (
    !(error instanceof ApiError) ||
    error.status !== 422 ||
    error.code !== 'VALIDATION_ERROR'
  ) {
    return false;
  }
  // Several rejected properties arrive joined with ", "; the clause must match
  // one of them in full.
  return error.message
    .split(/,\s*/)
    .some((message) => UNKNOWN_TARGET_PROPERTY.test(message.trim()));
}

/**
 * Tracks whether this API can filter the audit log by exact target. The first
 * 422 is remembered for the tab, so later deep links skip the failed probe and
 * go straight to the browser-side fallback.
 */
export function useAuditTargetFilter(): {
  fallback: boolean;
  reportUnsupported: (error: unknown) => void;
} {
  const [mode, setMode] = useState<AuditTargetFilterMode>(cachedMode);

  const reportUnsupported = useCallback((error: unknown) => {
    if (!isUnsupportedTargetFilter(error)) return;
    cachedMode = 'client';
    // Always switch this hook, even when another instance already cached the
    // fallback. Guarding on the cache left a component mounted before the
    // discovery stuck on 'unknown', probing the older API on every request.
    setMode('client');
  }, []);

  return { fallback: mode === 'client', reportUnsupported };
}
