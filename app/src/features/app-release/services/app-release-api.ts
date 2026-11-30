import type { ApiClient } from '@/services/api';

import { parseVersion } from '../domain/version';

/** What the API says about the builds it still serves. */
export type AppReleaseConfig = {
  /**
   * The oldest build the API serves. A build below it is asked to update only when the
   * configuration also names a page to send the picker to.
   */
  minSupportedVersion: string;
  /** The update page an out-of-date build opens; null when the floor cannot be enforced. */
  updateUrl: string | null;
};

const HTTPS_URL = /^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads `GET /app/config` without trusting it. A minimum version the app cannot compare is
 * not a configuration it can act on, so the whole answer is refused; an update URL that is
 * not https is dropped, because the screen would otherwise hand it to the OS to open.
 */
function parseAppReleaseConfig(body: unknown): AppReleaseConfig | null {
  if (!isRecord(body)) return null;

  const minimum = body.min_supported_version;
  if (typeof minimum !== 'string' || parseVersion(minimum) === null) return null;

  const rawUpdateUrl = body.update_url;
  if (rawUpdateUrl !== undefined && rawUpdateUrl !== null && typeof rawUpdateUrl !== 'string') {
    return null;
  }

  return {
    minSupportedVersion: minimum,
    updateUrl:
      typeof rawUpdateUrl === 'string' && HTTPS_URL.test(rawUpdateUrl) ? rawUpdateUrl : null,
  };
}

/**
 * Asks the API which builds it still serves. No token is sent: the endpoint is public, and the
 * answer is the same for every picker.
 *
 * Every failure answers `null` — offline, a refused request, a body the app cannot read. The
 * caller treats `null` as “no reason to block”, which is what keeps a launch in a forest with
 * no signal usable (ADR-005's offline rule at the app's front door).
 */
export async function fetchAppReleaseConfig(client: ApiClient): Promise<AppReleaseConfig | null> {
  try {
    const result = await client.request({
      method: 'GET',
      path: '/app/config',
      auth: false,
      parse: parseAppReleaseConfig,
    });

    return result.ok ? result.data : null;
  } catch {
    return null;
  }
}
