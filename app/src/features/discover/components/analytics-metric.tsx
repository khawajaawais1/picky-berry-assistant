import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/atoms';

/**
 * One figure of an analytics card: the value in the stat style over its label.
 *
 * It grows to fill its share of a row but refuses to shrink below the width its own figure
 * needs (`flexShrink: 0`). At the largest system text size two figures no longer fit side by
 * side on the 342 px column, and the row wraps them onto separate lines instead of breaking
 * “10 h 20 min” across three — the screen never scrolls sideways (ADR-019).
 */
export function AnalyticsMetric({
  label,
  testID,
  value,
}: {
  label: string;
  testID?: string;
  value: string;
}) {
  return (
    <View className="gap-xs" style={{ flexGrow: 1, flexShrink: 0 }} testID="analytics-metric">
      <AppText testID={testID} tone="accent" variant="stat">
        {value}
      </AppText>
      <AppText tone="muted" variant="metadata">
        {label}
      </AppText>
    </View>
  );
}

/** A row of analytics figures that wraps instead of squeezing them at large text sizes. */
export function AnalyticsMetricRow({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View className="w-full flex-row flex-wrap gap-gap" testID={testID}>
      {children}
    </View>
  );
}
