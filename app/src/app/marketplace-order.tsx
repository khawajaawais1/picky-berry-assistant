import { router, useCanGoBack } from 'expo-router';

import { MarketplaceUnavailable } from '@/features/marketplace';

/**
 * Screen 18 · Marketplace · Order: the order form for `?listing=`, or the order `?order=` names.
 * A placed order replaces the form, so going back does not reopen a form already sent. Paused: the API no longer
 * serves `/market/*`, so the route shows `MarketplaceUnavailable` (remaining-work-plan, task 1).
 */
export default function MarketOrderRoute() {
  const canGoBack = useCanGoBack();

  return <MarketplaceUnavailable onBack={canGoBack ? () => router.back() : undefined} />;
}
