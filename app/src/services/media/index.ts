import { appConfig } from '@/services/api/app-config';
import { sessionPort } from '@/services/session';

import { createMediaApi, type MediaApi } from './media-api';

export * from './media-api';
export * from './prepare-photo';
export * from './photo-capture';
export * from './expo-photo-capture';
export * from './expo-photo-resizer';

/**
 * The app's one media client: photo analysis through the team API, authenticated by the session
 * port. A build whose API base URL failed validation gets a client that sends nothing and says
 * why (`unconfigured`), as the API client does for the JSON endpoints.
 */
const config = appConfig();

export const appMediaApi: MediaApi = config.ok
  ? createMediaApi({ baseUrl: config.config.apiBaseUrl, tokens: sessionPort.tokens })
  : { analyze: async () => ({ ok: false, error: { kind: 'unconfigured' } }) };
