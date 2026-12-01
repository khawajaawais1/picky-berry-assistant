import { Platform } from 'react-native';

import { BASEMAP_STYLE_URL } from './basemap-style';
import { expoBasemapFileSystem } from './expo-basemap-file-system';
import { createOfflineBasemap, type OfflineBasemap } from './offline-basemap';

export * from './basemap-style';
export * from './offline-basemap';
export { useOfflineBasemap } from './use-offline-basemap';

async function fetchBasemapStyle(): Promise<unknown> {
  const response = await fetch(BASEMAP_STYLE_URL);
  if (!response.ok) throw new Error(`The basemap style answered HTTP ${response.status}`);
  return response.json();
}

/**
 * The app's offline map. None on the web export: MapLibre React Native has no web target, so
 * there is no map there to draw it.
 */
export const appOfflineBasemap: OfflineBasemap | undefined =
  Platform.OS === 'web'
    ? undefined
    : createOfflineBasemap({ fs: expoBasemapFileSystem, fetchStyle: fetchBasemapStyle });
