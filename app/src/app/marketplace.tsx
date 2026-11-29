import { router, useCanGoBack } from 'expo-router';

import { MarketplaceUnavailable } from '@/features/marketplace';

/**
 * Screen 15 · Marketplace · Browse: the active listings from the API. Paused: the API no longer
 * serves `/market/*`, so the route shows `MarketplaceUnavailable` (remaining-work-plan, task 1).
 */
export default function MarketBrowseRoute() {
  const canGoBack = useCanGoBack();

  return <MarketplaceUnavailable onBack={canGoBack ? () => router.back() : undefined} />;
}
