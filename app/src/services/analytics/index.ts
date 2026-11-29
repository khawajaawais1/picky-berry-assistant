import { apiClient } from '@/services/api';

import { createAnalyticsApi, type AnalyticsApi } from './analytics-api';

export * from './analytics-api';

/** The picker's own and the zones' privacy-suppressed analytics, through the team API. */
export const appAnalyticsApi: AnalyticsApi = createAnalyticsApi({ client: apiClient });
