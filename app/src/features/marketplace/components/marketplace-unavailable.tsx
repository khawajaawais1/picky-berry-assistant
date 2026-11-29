import { View } from 'react-native';

import { StatusMessage } from '@/components/molecules';
import { Screen } from '@/components/templates';
import { useTranslation } from '@/services/i18n';

export type MarketplaceUnavailableProps = {
  onBack?: () => void;
};

/**
 * What every marketplace route shows while the marketplace is paused: the API no longer serves
 * `/market/*` (picky-server `b0273fa`), so a listing, chat or order screen could only fail. A
 * plain sentence says so instead, and no market call is made (docs/plans/remaining-work-plan.md,
 * task 1). The marketplace screens themselves are kept for when the service returns.
 */
export function MarketplaceUnavailable({ onBack }: MarketplaceUnavailableProps) {
  const { t } = useTranslation();

  return (
    <Screen
      edges={['top']}
      eyebrow={t('market.eyebrow.browse')}
      onBack={onBack}
      title={t('market.title.browse')}
    >
      <View className="w-full gap-section">
        <StatusMessage testID="marketplace-unavailable" tone="muted" variant="bodySmall">
          {t('market.unavailable')}
        </StatusMessage>
      </View>
    </Screen>
  );
}
