import { View } from 'react-native';

import { AppText } from '@/components/atoms';

/** One figure of an analytics card: the value in the stat style over its label. */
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
    <View className="flex-1 gap-xs">
      <AppText testID={testID} tone="accent" variant="stat">
        {value}
      </AppText>
      <AppText tone="muted" variant="metadata">
        {label}
      </AppText>
    </View>
  );
}
