import { Injectable } from '@nestjs/common';

/** The oldest mobile build this API serves when the deployment names none. */
export const INERT_MIN_SUPPORTED_VERSION = '0.0.0';

const VERSION = /^\d+\.\d+\.\d+$/;
const HTTPS_URL = /^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i;

export interface AppConfigResponse {
  /** The oldest app version this API serves; older builds are asked to update. */
  min_supported_version: string;
  /** Where an out-of-date build sends the picker, or null when no store page is configured. */
  update_url: string | null;
}

/**
 * The launch configuration a build reads before it knows whether the API still serves it.
 *
 * Both values are deployment configuration, not database state: a version the API no longer
 * supports is decided when the API is released, and reading it costs no query. A malformed
 * value is deliberately inert — `0.0.0` blocks nobody and a non-https URL is dropped — because
 * a typo in an environment variable must not strand every picker on an upgrade screen. The
 * environment schema rejects such values at boot; this boundary is the second line.
 */
export function appConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): AppConfigResponse {
  const minimum = env.APP_MIN_SUPPORTED_VERSION?.trim();
  const updateUrl = env.APP_UPDATE_URL?.trim();

  return {
    min_supported_version:
      minimum && VERSION.test(minimum) ? minimum : INERT_MIN_SUPPORTED_VERSION,
    update_url: updateUrl && HTTPS_URL.test(updateUrl) ? updateUrl : null,
  };
}

@Injectable()
export class AppConfigService {
  config(): AppConfigResponse {
    return appConfigFromEnv();
  }
}
