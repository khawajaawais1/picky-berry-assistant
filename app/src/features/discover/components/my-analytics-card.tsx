import { View } from 'react-native';

import { AppText } from '@/components/atoms';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { MyAnalytics } from '@/services/analytics';
import { interpolate, useTranslation } from '@/services/i18n';

import { formatAverageRating, formatStay } from '../domain/analytics-insights';
import { AnalyticsMetric, AnalyticsMetricRow } from './analytics-metric';
import { DailyChart } from './daily-chart';
import { speciesLabelKey } from './species-copy';

export type MyAnalyticsCardProps = {
  analytics: MyAnalytics;
};

/**
 * The picker's rolling activity (`GET /me/analytics`): the last N days' visits, time spent in
 * zones, median stay and reports, then the zones they went back to most and their reports by
 * berry. It sits beside the season card, which counts the calendar season instead.
 */
export function MyAnalyticsCard({ analytics }: MyAnalyticsCardProps) {
  const { colors } = useAppTheme();
  const { locale, t } = useTranslation();
  const days = String(analytics.window.days);
  const { visits, zonesVisited, reports } = analytics;

  return (
    <View
      className="w-full gap-cardGap rounded-lg px-section py-section"
      style={{ borderColor: colors.border, borderWidth: 1 }}
      testID="my-analytics"
    >
      <AppText style={{ fontWeight: '600' }} variant="bodySmall">
        {interpolate(t('discover.analytics.title'), { days })}
      </AppText>

      {visits.count === 0 && reports.count === 0 ? (
        <AppText testID="my-analytics-empty" tone="muted" variant="bodySmall">
          {interpolate(t('discover.analytics.empty'), { days })}
        </AppText>
      ) : (
        <>
          <AnalyticsMetricRow>
            <AnalyticsMetric
              label={t('discover.analytics.metric.visits')}
              testID="my-analytics-visits"
              value={String(visits.count)}
            />
            <AnalyticsMetric
              label={t('discover.analytics.metric.stay')}
              testID="my-analytics-stay"
              value={formatStay(visits.totalStayMin)}
            />
          </AnalyticsMetricRow>
          <AnalyticsMetricRow>
            <AnalyticsMetric
              label={t('discover.analytics.metric.median')}
              testID="my-analytics-median"
              value={formatStay(visits.medianStayMin)}
            />
            <AnalyticsMetric
              label={t('discover.analytics.metric.reports')}
              testID="my-analytics-reports"
              value={String(reports.count)}
            />
          </AnalyticsMetricRow>

          <DailyChart days={analytics.daily} />

          {zonesVisited.top.length > 0 ? (
            <View className="w-full gap-xs">
              <AppText variant="cardTitle">{t('discover.analytics.topZones')}</AppText>
              {zonesVisited.top.map((zone) => (
                <AppText key={zone.zoneId} tone="muted" variant="metadata">
                  {interpolate(
                    t(
                      zone.visits === 1
                        ? 'discover.analytics.zone.one'
                        : 'discover.analytics.zone.many',
                    ),
                    {
                      count: String(zone.visits),
                      zone: zone.zoneName ?? t('discover.season.recorded.unknownZone'),
                    },
                  )}
                </AppText>
              ))}
            </View>
          ) : null}

          {reports.bySpecies.length > 0 ? (
            <View className="w-full gap-xs">
              <AppText variant="cardTitle">{t('discover.analytics.bySpecies')}</AppText>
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
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
