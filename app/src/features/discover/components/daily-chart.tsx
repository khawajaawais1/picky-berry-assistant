import { View } from 'react-native';

import { AppText } from '@/components/atoms';
import { useAppTheme } from '@/hooks/use-app-theme';
import { interpolate, useTranslation } from '@/services/i18n';

import { dailyBars, formatDay } from '../domain/analytics-insights';

/** The plot's height in points; a bar's height is its share of the window's busiest day. */
const CHART_HEIGHT = 44;
/** A quiet day still gets a sliver, so the row never looks like a gap in the data. */
const FLOOR_HEIGHT = 2;

export type DailyChartDay = {
  date: string;
  /** `null` is a day the API hid for privacy, which is not the same as a day with no activity. */
  visits: number | null;
};

/**
 * A window day by day, one bar per day: heights scaled to its busiest day, a day the API hid for
 * privacy drawn as a hollow column and named as hidden, never as a zero. The first and last dates
 * sit under the bars, and every bar names its own day for assistive technology.
 */
export function DailyChart({
  days,
  testID = 'daily-chart',
}: {
  days: readonly DailyChartDay[];
  testID?: string;
}) {
  const { colors } = useAppTheme();
  const { locale, t } = useTranslation();

  if (days.length === 0) return null;

  const bars = dailyBars(days.map((day) => day.visits));

  return (
    <View className="w-full gap-xs" testID={testID}>
      <AppText tone="muted" variant="metadata">
        {t('discover.daily.title')}
      </AppText>

      <View className="w-full flex-row items-end" style={{ height: CHART_HEIGHT }}>
        {days.map((day, index) => {
          const bar = bars[index];
          const label = interpolate(
            t(
              bar.hidden
                ? 'discover.daily.hidden'
                : bar.value === 1
                  ? 'discover.daily.day.one'
                  : 'discover.daily.day.many',
            ),
            { count: String(bar.value ?? 0), date: formatDay(day.date, locale) },
          );
          return (
            <View
              accessibilityLabel={label}
              accessible
              key={day.date}
              style={
                // A masked block reads as withheld data; an outline would read as a full bar.
                bar.hidden
                  ? {
                      backgroundColor: colors.accentMuted,
                      flex: 1,
                      height: CHART_HEIGHT,
                      marginHorizontal: 1,
                    }
                  : {
                      backgroundColor: bar.value === 0 ? colors.border : colors.accent,
                      flex: 1,
                      height: Math.max(FLOOR_HEIGHT, Math.round(bar.height * CHART_HEIGHT)),
                      marginHorizontal: 1,
                    }
              }
              testID={`daily-bar-${index}`}
            />
          );
        })}
      </View>

      <View className="w-full flex-row justify-between">
        <AppText tone="muted" variant="metadata">
          {formatDay(days[0].date, locale)}
        </AppText>
        <AppText tone="muted" variant="metadata">
          {formatDay(days[days.length - 1].date, locale)}
        </AppText>
      </View>
    </View>
  );
}
