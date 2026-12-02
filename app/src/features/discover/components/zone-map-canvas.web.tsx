import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { zoneSourceKind } from '@/config/env';
import { useAppTheme } from '@/hooks/use-app-theme';

import { zoneBounds } from '../domain/zone-map-projection';
import {
  ZONE_CONFIDENT_OPACITY,
  ZONE_LOW_CONFIDENCE_OPACITY,
  ZONE_SCORE_BANDS,
} from '../domain/zone-score-band';
import { zoneFeatureCollection } from '../domain/zone-source';
import { PILOT_BBOX } from '../services/api-zone-source';
import type { ZoneMapCanvasProps } from './zone-map-canvas-props';
import { ZoneMapSvg } from './zone-map-svg';

const USE_STUB_SVG = zoneSourceKind() === 'stub';

/**
 * In live web builds MapLibre GL draws an OpenStreetMap basemap under the zone hexagons.
 * In the layout/accessibility stub harness (`EXPO_PUBLIC_ZONE_SOURCE=stub`) we keep the
 * deterministic SVG fallback so the 50-ring SVG geometry checks stay intact.
 */
export const ZONE_MAP_HAS_BASEMAP = !USE_STUB_SVG;

const ZONES_SOURCE_ID = 'picky-zones';
const ZONES_FILL_LAYER_ID = 'picky-zones-fill';
const ZONES_LINE_LAYER_ID = 'picky-zones-line';
const SELECTED_ZONE_OPACITY = 0.85;
const PILOT_BOUNDS: [[number, number], [number, number]] = [
  [PILOT_BBOX[0], PILOT_BBOX[1]],
  [PILOT_BBOX[2], PILOT_BBOX[3]],
];

function buildWebMapStyle(
  data: ReturnType<typeof zoneFeatureCollection>,
  palette: ReturnType<typeof useAppTheme>['colors'],
): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
      },
      [ZONES_SOURCE_ID]: {
        type: 'geojson',
        data,
      },
    },
    layers: [
      {
        id: 'osm-tiles',
        type: 'raster',
        source: 'osm',
        minzoom: 0,
        maxzoom: 19,
      },
      {
        id: ZONES_FILL_LAYER_ID,
        type: 'fill',
        source: ZONES_SOURCE_ID,
        paint: {
          'fill-color': [
            'match',
            ['get', 'band'],
            ...ZONE_SCORE_BANDS.flatMap((band) => [band.min, palette[band.fill]]),
            palette.mapScoreLowest,
          ] as unknown as string,
          'fill-opacity': [
            'case',
            ['get', 'selected'],
            SELECTED_ZONE_OPACITY,
            ['get', 'lowConfidence'],
            ZONE_LOW_CONFIDENCE_OPACITY,
            ZONE_CONFIDENT_OPACITY,
          ] as unknown as number,
        },
      },
      {
        id: ZONES_LINE_LAYER_ID,
        type: 'line',
        source: ZONES_SOURCE_ID,
        paint: {
          'line-color': [
            'match',
            ['get', 'band'],
            ...ZONE_SCORE_BANDS.flatMap((band) => [band.min, palette[band.line]]),
            palette.mapScoreLowestLine,
          ] as unknown as string,
          'line-opacity': ['case', ['get', 'selected'], 1, 0.85] as unknown as number,
          'line-width': ['case', ['get', 'selected'], 3, 1.5] as unknown as number,
        },
      },
    ],
  };
}

export function ZoneMapCanvas(props: ZoneMapCanvasProps) {
  if (USE_STUB_SVG) {
    return <ZoneMapSvg {...props} />;
  }

  return <WebMapLibreCanvas {...props} />;
}

function WebMapLibreCanvas(props: ZoneMapCanvasProps) {
  const { fullscreen = false, height, label, onSelectZone, selectedZoneId, zones } = props;
  const { colors } = useAppTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectZoneRef = useRef(onSelectZone);

  const [webglFailed, setWebglFailed] = useState(false);

  const data = useMemo(() => zoneFeatureCollection(zones, selectedZoneId), [selectedZoneId, zones]);
  const dataRef = useRef(data);

  const bounds = useMemo<[[number, number], [number, number]]>(() => {
    const b = zoneBounds(zones.map((zone) => zone.ring));
    return b === null
      ? PILOT_BOUNDS
      : [
          [b[0], b[1]],
          [b[2], b[3]],
        ];
  }, [zones]);
  const boundsRef = useRef(bounds);
  const colorsRef = useRef(colors);

  const padding = useMemo(
    () =>
      fullscreen
        ? { top: 150, right: 24, bottom: 210, left: 24 }
        : { top: 20, right: 20, bottom: 20, left: 20 },
    [fullscreen],
  );
  const paddingRef = useRef(padding);

  // Keep the latest values available to the long-lived map callbacks. A layout effect runs before
  // the map-creating effect below, so the first map reads current values too.
  useLayoutEffect(() => {
    onSelectZoneRef.current = onSelectZone;
    dataRef.current = data;
    boundsRef.current = bounds;
    colorsRef.current = colors;
    paddingRef.current = padding;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return;

    let cancelled = false;
    let map: MapLibreMap | null = null;

    void import('maplibre-gl')
      .then((maplibregl) => {
        if (cancelled || !containerRef.current) return;

        maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

        const instance = new maplibregl.Map({
          container: containerRef.current,
          style: buildWebMapStyle(dataRef.current, colorsRef.current),
          bounds: boundsRef.current,
          fitBoundsOptions: { padding: paddingRef.current, animate: false },
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          minZoom: 8,
          maxZoom: 17,
        });

        map = instance;
        mapRef.current = instance;

        instance.on('click', ZONES_FILL_LAYER_ID, (event) => {
          const id = event.features?.[0]?.id ?? event.features?.[0]?.properties?.id;
          if (typeof id === 'string') {
            onSelectZoneRef.current?.(id);
          }
        });

        instance.on('mouseenter', ZONES_FILL_LAYER_ID, () => {
          instance.getCanvas().style.cursor = 'pointer';
        });

        instance.on('mouseleave', ZONES_FILL_LAYER_ID, () => {
          instance.getCanvas().style.cursor = '';
        });
      })
      .catch(() => {
        if (!cancelled) setWebglFailed(true);
      });

    return () => {
      cancelled = true;
      mapRef.current = null;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const source = map.getSource(ZONES_SOURCE_ID) as GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
    }
  }, [data]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    map.fitBounds(bounds, { padding, duration: 250 });
  }, [bounds, padding]);

  if (webglFailed) {
    return <ZoneMapSvg {...props} />;
  }

  return (
    <View style={fullscreen ? { flex: 1, width: '100%' } : { height, width: '100%' }}>
      <div
        aria-label={label}
        data-testid="zone-map-drawing"
        ref={containerRef}
        role="img"
        style={{ height: '100%', width: '100%' }}
      />
    </View>
  );
}
