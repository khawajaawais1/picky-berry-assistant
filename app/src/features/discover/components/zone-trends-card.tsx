import { View } from 'react-native';

import { AppText } from '@/components/atoms';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { ZoneAnalytics } from '@/services/analytics';
import { interpolate, useTranslation } from '@/services/i18n';

import { formatAverageRating, formatStay } from '../domain/analytics-insights';
import { AnalyticsMetric, AnalyticsMetricRow } from './analytics-metric';
import { DailyChart } from './daily-chart';
import { speciesLabelKey } from './species-copy';

export type ZoneTrendsCardProps = {
  analytics: ZoneAnalytics;
};

/**
 * A zone's recent activity from every picker (`GET /analytics/zones/:id`). The API suppresses a
 * block when fewer than `min_users` people are behind it, so a hidden block says why in words and
 * never prints a zero that would read as "nobody was here".
 */
export function ZoneTrendsCard({ analytics }: ZoneTrendsCardProps) {
  const { colors } = useAppTheme();
  const { locale, t } = useTranslation();
  const { visits, reports } = analytics;
  const min = String(analytics.minUsers);

  return (
    <View
      className="w-full gap-cardGap rounded-lg px-section py-section"
      style={{ borderColor: colors.border, borderWidth: 1 }}
      testID="zone-trends"
    >
      <AppText style={{ fontWeight: '600' }} variant="bodySmall">
        {interpolate(t('discover.zoneTrends.title'), { days: String(analytics.window.days) })}
      </AppText>

      {visits.suppressed ? (
        <AppText testID="zone-trends-visits-hidden" tone="muted" variant="metadata">
          {interpolate(t('discover.zoneTrends.visitsHidden'), { min })}
        </AppText>
      ) : (
        <>
          <AnalyticsMetricRow>
            <AnalyticsMetric
              label={t('discover.analytics.metric.visits')}
              testID="zone-trends-visits"
              value={String(visits.count)}
            />
            <AnalyticsMetric
              label={t('discover.zoneTrends.metric.visitors')}
              testID="zone-trends-visitors"
              value={String(visits.visitors)}
            />
            <AnalyticsMetric
              label={t('discover.analytics.metric.median')}
              testID="zone-trends-median"
              value={formatStay(visits.medianStayMin)}
            />
          </AnalyticsMetricRow>
          <DailyChart days={analytics.daily} />
        </>
      )}

      {reports.suppressed ? (
        <AppText testID="zone-trends-reports-hidden" tone="muted" variant="metadata">
          {interpolate(t('discover.zoneTrends.reportsHidden'), { min })}
        </AppText>
      ) : (
        <>
          <AnalyticsMetricRow>
            <AnalyticsMetric
              label={t('discover.analytics.metric.reports')}
              testID="zone-trends-reports"
              value={String(reports.count)}
            />
            <AnalyticsMetric
              label={t('discover.zoneTrends.metric.rating')}
              testID="zone-trends-rating"
              value={formatAverageRating(reports.avgRating, locale)}
            />
          </AnalyticsMetricRow>
          {reports.bySpecies.map((entry) => {
            const key = speciesLabelKey(entry.species);
            return (
              <AppText key={entry.species} tone="muted" variant="metadata">
                {interpolate(
                  t(
                    entry.count === 1
                      ? 'discover.analytics.species.one'
                      : 'discover.analytics.species.many',
                  ),
                  {
                    count: String(entry.count),
                    rating: formatAverageRating(entry.avgRating, locale),
                    species: key ? t(key) : entry.species,
                  },
                )}
              </AppText>
            );
          })}
        </>
      )}
    </View>
  );
}
