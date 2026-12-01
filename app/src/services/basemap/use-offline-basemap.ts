import { useEffect, useSyncExternalStore } from 'react';

import type { OfflineBasemap, OfflineBasemapState } from './offline-basemap';

const NONE: OfflineBasemapState = { status: 'none' };
const noSubscription = () => () => {};
const noState = () => NONE;

/**
 * The offline map's state, for the map that draws it and the screen that downloads it. The first
 * reader looks for a kept map (`load`, which asks nothing of the network). A build that cannot
 * keep a map — the web export has no MapLibre — reads as no map at all.
 */
export function useOfflineBasemap(basemap: OfflineBasemap | undefined): OfflineBasemapState {
  const state = useSyncExternalStore(
    basemap?.subscribe ?? noSubscription,
    basemap?.getState ?? noState,
    noState,
  );

  useEffect(() => {
    // `load` never rejects: a kept map it cannot read is no map.
    if (basemap?.getState().status === 'unknown') void basemap.load();
  }, [basemap]);

  return state;
}
