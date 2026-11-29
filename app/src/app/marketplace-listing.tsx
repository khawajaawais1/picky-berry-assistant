import { router, useCanGoBack } from 'expo-router';

import { MarketplaceUnavailable } from '@/features/marketplace';

/**
 * Screen 16 · Marketplace · Listing detail, for the listing the browse screen opened. Paused: the API no longer
 * serves `/market/*`, so the route shows `MarketplaceUnavailable` (remaining-work-plan, task 1).
 */
export default function MarketListingRoute() {
  const canGoBack = useCanGoBack();

  return <MarketplaceUnavailable onBack={canGoBack ? () => router.back() : undefined} />;
}
