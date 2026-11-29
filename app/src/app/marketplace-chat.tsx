import { router, useCanGoBack } from 'expo-router';

import { MarketplaceUnavailable } from '@/features/marketplace';

/**
 * Screen 17 · Marketplace · Seller chat, on the listing it was opened from. Paused: the API no longer
 * serves `/market/*`, so the route shows `MarketplaceUnavailable` (remaining-work-plan, task 1).
 */
export default function MarketChatRoute() {
  const canGoBack = useCanGoBack();

  return <MarketplaceUnavailable onBack={canGoBack ? () => router.back() : undefined} />;
}
