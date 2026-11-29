import { API_BASE } from '../api/client';

export type AppEnvironment = 'production' | 'staging' | 'local';

export const ENVIRONMENT_LABELS: Record<AppEnvironment, string> = {
  production: 'Production',
  staging: 'Staging',
  local: 'Local',
};

/** The exact word the operator types before a destructive production action. */
export const PRODUCTION_CONFIRMATION = 'production';

const LOCAL_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
]);
const PRIVATE_IPV4 =
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;
const STAGING_MARKER = /(^|[.-])(staging|stage|preview|dev|test)([.-]|$)/;

function defaultLocationOrigin(): string {
  return typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
}

/**
 * A browser can be pointed at a production, staging or local API. We classify the
 * resolved API hostname rather than trusting a separate "environment" variable:
 * that is the value the requests actually use, so it cannot drift from the target.
 */
export function resolveEnvironment(
  apiBaseUrl: string,
  locationOrigin: string = defaultLocationOrigin(),
): AppEnvironment {
  let hostname: string;
  try {
    hostname = new URL(apiBaseUrl, locationOrigin).hostname.toLowerCase();
  } catch {
    return 'production';
  }

  if (
    LOCAL_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.localhost') ||
    PRIVATE_IPV4.test(hostname)
  ) {
    return 'local';
  }
  if (STAGING_MARKER.test(hostname) || hostname.includes('-git-')) {
    return 'staging';
  }
  return 'production';
}

export function resolveApiOrigin(
  apiBaseUrl: string,
  locationOrigin: string = defaultLocationOrigin(),
): string {
  try {
    return new URL(apiBaseUrl, locationOrigin).origin;
  } catch {
    return apiBaseUrl;
  }
}

function buildSha(): string {
  if (typeof __ADMIN_BUILD_SHA__ === 'string' && __ADMIN_BUILD_SHA__.trim()) {
    return __ADMIN_BUILD_SHA__.trim();
  }
  return 'unknown';
}

export const CONSOLE_ENVIRONMENT = resolveEnvironment(API_BASE);
export const API_ORIGIN = resolveApiOrigin(API_BASE);
export const CONSOLE_BUILD_SHA = buildSha();

export function environmentLabel(environment: AppEnvironment): string {
  return ENVIRONMENT_LABELS[environment];
}

export function shortBuildSha(sha: string): string {
  const trimmed = sha.trim();
  if (!trimmed || trimmed === 'unknown') return 'unknown';
  const [commit, ...suffix] = trimmed.split('-');
  return `${commit.slice(0, 7)}${suffix.length ? `-${suffix.join('-')}` : ''}`;
}

export function requiresProductionConfirmation(
  destructive: boolean,
  environment: AppEnvironment = CONSOLE_ENVIRONMENT,
): boolean {
  return destructive && environment === 'production';
}
