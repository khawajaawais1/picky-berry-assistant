import * as Network from 'expo-network';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import type { SyncCoordinator } from './sync-coordinator';

/**
 * Decides when the phone sends what it saved offline (feature 6.9): when the app shell opens, when
 * the connection comes back after it was lost, and when the app returns to the foreground. Each
 * is an event the platform reports, not a timer (ADR-063). It draws nothing.
 *
 * A pass never rejects: a queue that could not be sent keeps its entries for the next one, and the
 * pass's own result names a queue whose storage failed, for a screen that shows it.
 */
export type SyncTriggersProps = {
  sync: Pick<SyncCoordinator, 'sync'>;
};

/**
 * Whether the platform says the phone is offline. A connection with no internet behind it is
 * offline for everything the app would send; a platform that has not answered is not offline.
 */
function isOffline(state: Network.NetworkState): boolean {
  return state.isConnected === false || state.isInternetReachable === false;
}

export function SyncTriggers({ sync }: SyncTriggersProps) {
  const latest = useRef(sync);
  useEffect(() => {
    latest.current = sync;
  });

  useEffect(() => {
    const run = () => void latest.current.sync();
    let wasOffline = false;

    run();

    const network = Network.addNetworkStateListener((state) => {
      const offline = isOffline(state);
      // Only a return from a known loss: the first answer after launch, or a switch from Wi-Fi to
      // mobile data, is not new signal, and the launch pass already ran.
      const online = !offline && (state.isConnected === true || state.isInternetReachable === true);
      if (wasOffline && online) run();
      if (offline) wasOffline = true;
      else if (online) wasOffline = false;
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });

    return () => {
      network.remove();
      appState.remove();
    };
  }, []);

  return null;
}
