import { router, useCanGoBack, useLocalSearchParams } from 'expo-router';

import { appZoneSource, isSpecies, RouteToZoneScreen } from '@/features/discover';
import { usePrivacyConsent } from '@/hooks/use-privacy-consent';

/**
 * Screen 08 · Core picker · Route to zone (Figma node `5:23106`), reached from the zone screen's
 * “Navigate” with the zone and berry it was reading. “Cancel route” always has somewhere to go;
 * “Start walking” opens the visit (screen 09).
 */
export default function RouteToZoneRoute() {
  const canGoBack = useCanGoBack();
  const params = useLocalSearchParams<{ species?: string; zone?: string }>();
  // Visits start only from visit tracking, so a phone that has not agreed to it cannot start a walk.
  // While the record is being read nothing is claimed either way.
  const privacy = usePrivacyConsent();
  const trackingOff = !privacy.loading && privacy.consent?.visitTracking !== true;

  return (
    <RouteToZoneScreen
      onBack={canGoBack ? () => router.back() : undefined}
      onCancel={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}
      onOpenPrivacy={() => router.push('/privacy-settings')}
      onStart={() => router.push('/active-visit')}
      species={isSpecies(params.species) ? params.species : undefined}
      trackingOff={trackingOff}
      zoneId={params.zone}
      zoneSource={appZoneSource}
    />
  );
}
