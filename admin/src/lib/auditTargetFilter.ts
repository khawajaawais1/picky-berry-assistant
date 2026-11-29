import { useCallback, useState } from 'react';
import { ApiError } from '../api/client';

export type AuditTargetFilterMode = 'unknown' | 'exact' | 'client';

let cachedMode: AuditTargetFilterMode = 'unknown';

/** Test seam. The capability is otherwise discovered once per browser session. */
export function resetAuditTargetFilterMode(): void {
  cachedMode = 'unknown';
}

/**
 * An API built before the exact-target audit filter rejects `target_id` as an
 * unknown property (422 VALIDATION_ERROR) instead of ignoring it. Only that
 * answer selects the browser-side fallback; any other failure stays an error.
 */
export function isUnsupportedTargetFilter(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 422 &&
    error.code === 'VALIDATION_ERROR' &&
    /target_id/i.test(error.message)
  );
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
    if (cachedMode !== 'client') {
      cachedMode = 'client';
      setMode('client');
    }
  }, []);

  return { fallback: mode === 'client', reportUnsupported };
}
