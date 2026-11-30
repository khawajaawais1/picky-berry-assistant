import { router } from 'expo-router';
import { useMemo } from 'react';

import {
  AlertsScreen,
  appReasoningAlertsSource,
  appZoneSource,
  PILOT_ZONE_SPECIES,
  useZones,
} from '@/features/discover';
import { appAccountApi, appProfileApi } from '@/features/privacy';
import { appPushPort } from '@/services/push';

/**
 * Screen 12 · Core picker · Alerts and forecast (Figma node `5:23439`): the reasoning backend's alerts
 * (`GET /api/v1/alerts`), each opening its zone, and the account's alert preferences (ADR-067). A tab, so
 * no back control (AGENTS.md §11.2).
 */
export default function AlertsRoute() {
  // The zones this phone reads. The reasoning service scores more zones than the pilot area, and
  // an alert for one the phone cannot open is a dead end, so the screen leaves those out.
  const { status, zones } = useZones(appZoneSource, PILOT_ZONE_SPECIES);
  const readableZoneIds = useMemo(
    () => (status === 'ready' ? new Set(zones.map((zone) => zone.id)) : undefined),
    [status, zones],
  );

  return (
    <AlertsScreen
      accountApi={appProfileApi}
      alertsSource={appReasoningAlertsSource}
      onOpenPreferences={() => router.push('/alert-preferences')}
      onOpenZone={(zone, species) =>
        router.push({ pathname: '/zone-details', params: { species, zone } })
      }
      push={appPushPort}
      readableZoneIds={readableZoneIds}
      register={(device) => appAccountApi.registerDevice(device)}
    />
  );
}
