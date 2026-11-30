# ADR-075 — The offline map is the pilot's PMTiles file, with its sprite and fonts, kept on the phone

- **Status:** Proposed (2026-12-01). The app side is built. The owner still has to confirm the host
  (open question 30).
- **Date:** 2026-12-01
- **Deciders:** Drafted by the app developer, who was asked to "go with the current resources we
  have". The owner confirms the host.
- **Extends:** [ADR-031](ADR-031-a-real-basemap-osm-derived-tiles-we-host.md), which sets the
  basemap's shape: OSM-derived Protomaps PMTiles that the team hosts. It also changes the provider
  that [ADR-070](ADR-070-the-discover-map-becomes-the-screen.md) kept (OpenFreeMap).

## Context

Feature 6.9 asks that the map work in the forest without a signal. The data side has published the
pilot basemap as a GitHub release (`basemap-pilot-20261130`). The release holds two files:

- `jyvaskyla-pilot.pmtiles`: about 17 MB, 60 × 60 km around Jyväskylä, zooms 0–14;
- `style.json`: Protomaps light, with its `pmtiles://https://…` source, plus a sprite and fonts
  served from `protomaps.github.io`.

These findings were checked on the Android emulator with MapLibre Android 13.6.1
(`@maplibre/maplibre-react-native` 11.5.1):

1. MapLibre draws the remote `pmtiles://https://` style live.
2. **MapLibre's offline packs (`OfflineManager.createPack`) cannot keep a PMTiles source.** A pack
   fetched the sprite and the fonts and no tile at all ("Unable to parse resourceUrl pmtiles://").
3. A downloaded `.pmtiles` file, read through `pmtiles://file://…`, **draws the full map with the
   network off and the ambient cache cleared**. No call to `NetworkManager.setConnected` is needed.
4. Offline, **a style whose sprite and fonts are remote draws nothing**: the map stays grey while the
   sprite load fails. When the sprite and fonts were downloaded too and the style pointed at the
   local copies, the map drew with its labels.

## Decision

- **Live map.** Screen 06 reads the team's pilot style (`BASEMAP_STYLE_URL` in
  `src/services/basemap/`) in place of OpenFreeMap.
- **Offline map.** Screen 13 gets an **Offline map** card. When the picker taps download, the app
  fetches the style and checks it strictly (`parseBasemapStyle`). It refuses any non-PMTiles
  source, any address that is not https, and any style it could not keep. It then downloads:
  - the map file;
  - the sprite at 1× and 2×;
  - for every font stack the style uses, the character ranges in `GLYPH_RANGES`: Latin, Latin-1,
    Latin Extended-A, combining marks, Cyrillic and punctuation.

  The files go into `documentDirectory/basemap/incoming/`. They replace `basemap/current/` only once
  every file has arrived. Any failure deletes the incoming folder and the card says so.
- **Where the map draws from.** While a kept map exists, the map is handed a copy of the style
  (`localBasemapStyle`) whose source, sprite and fonts are `file://` paths. The kept map is read
  back on launch without asking the network. A kept map the app cannot read counts as no map; the
  map never gets a broken one.
- **What the card shows.** Its progress (files done out of the total) and the kept map's size and
  date. The card also offers to delete the map, and the storage card counts the kept map's size.
- **The documents folder, not the cache.** The system may clear a cache when space runs low.
- **No personal data is stored.** The kept map holds the pilot area's map, the same for everyone,
  and the time it was downloaded. Only this app on this phone reads it. Screen 13 shows it and its
  size. It is not corrected, only downloaded again. It is deleted from screen 13 or with the app.
  Signing out leaves it in place, because it says nothing about the picker.

## Alternatives considered

- **MapLibre offline packs.** These are what ADR-031 expected. They do not work with PMTiles
  (finding 2). They would need a tile server (`{z}/{x}/{y}` URLs), and the team does not run one.
- **Strip the labels and icons and keep only the map file.** This draws offline (finding 3), but the
  map has no place or road names, which is exactly what a picker needs to find their way. It was
  rejected because the sprite and fonts add only a few megabytes.
- **Keep OpenFreeMap live and use the pilot file only offline.** The map would look different with
  and without a signal. OpenFreeMap would also keep receiving the viewed area. Rejected.

## Consequences

- **The host is GitHub for now.** Two kinds of request go to it:
  - the live map's tile range requests, which reveal the viewed area;
  - the one download.

  GitHub is a US provider, so this host is **not** a decision this ADR can make
  (AGENTS.md §11). It moves the existing disclosure from OpenFreeMap to GitHub and
  `protomaps.github.io` until the owner picks the final host (open question 30). To move hosts,
  change the one URL. Nothing else changes.
- The style's sprite and fonts are still read from `protomaps.github.io` when online.
- The download is about 17–18 MB with no resume. A failed download starts again from the
  beginning.
- The map's area and zoom levels are whatever the data side builds. A newer release needs a new URL
  in the app. There is no update check yet.
- **The map never swaps styles in place.** On Android, when the style of a mounted map was swapped
  (remote URL → kept style), the zone layers were lost, and the basemap drew without its
  hexagons. So the map mounts only once the phone has said whether a kept map exists, and it
  remounts (`key`) when a map is kept or deleted. Both behaviours are tested in
  `zone-map.test.tsx`.
- The web export has no MapLibre, so it has no offline map card (`appOfflineBasemap` is undefined
  there).
