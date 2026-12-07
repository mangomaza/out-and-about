# ADR-032: A Map tab with MapLibre and OpenFreeMap

## Status

Accepted (7 Dec 2026).

## Context

Each pick says how far away it is, but a list can't show that three of them are on the same street or which side of the river they're on. A map can. The app has no server and no keys, its main JS is about 83 KB gzipped, and it has to look right in Sky pool and in Pink Lake neon (ADR-030). It also says your location never leaves the phone, so whatever draws the map has to keep that true, or say exactly where it stops being true.

## Decision

A Map tab between Picks and Saved, drawn with MapLibre GL JS 6 on OpenFreeMap's free vector tiles. `npm run map-styles` fetches OpenFreeMap's Positron style and `scripts/restyle-map.ts` recolours it for day and night, puts grass back in, and drops the raster relief and every layer that needs Positron's icon sprite (road shields, airports, boundaries), so no sprite gets downloaded. The two styles are committed as `src/map/day.json` and `night.json`. The picks go on top as GeoJSON circle layers, coral rings by day and glowing pink ones at night, with a bigger ring for the chosen one and a dot for you. MapLibre works out the difference between two styles, so a new look or a new chosen pin is a quick update. Tapping a pin opens a card with Let's go and Save, and a list of the pins as buttons does the same job for VoiceOver and keyboards.

MapLibre only comes in through `import()` in `src/MapTab.tsx`, so the main JS grows by about 1.3 KB. It gets a chunk of its own whose name only changes when MapLibre does. The service worker plugin leaves anything only a dynamic import reaches out of the install list (`scripts/precache.ts`). It gets cached the first time the tab opens, and a new build copies it across from the old build's cache (`carryOver` in `src/sw/offline.ts`). Tiles aren't cached by the worker. If the code or the first tiles can't load, the tab says "The map needs signal. Your picks are still on the Picks tab." with Try again.

OpenFreeMap's terms (read 7 Dec 2026) allow this kind of use with no key or sign-up. The limits are on bulk downloading: an offline download has to be started by the person, at most 3,000 tiles and 50 MB, no more than 4 requests at once, and no other automated collection. It's given as is and can stop without notice. Its privacy page says access logs leave out IPs, error logs can include the IP and the address asked for, logs go after 7 days (30 for a security incident), and it runs on Hetzner in Germany and Finland, possibly through Cloudflare.

## Consequences

The first time the Map tab opens near Northbridge on Walk, it downloads about 450 KB of map code (286 KB of MapLibre, its 149 KB worker, 10 KB of CSS and 6 KB of the app's own map code) and about 400 KB from OpenFreeMap (four tiles at 349 KB, one range of label glyphs at 45 KB and the 2 KB tile index), so about 850 KB once. After that the code comes from the worker, and the tiles come from the browser's cache while it keeps them, since OpenFreeMap sends them with a ten year max-age. Version 5 of MapLibre would be about 175 KB smaller, since it bundles its worker inside one script, but it's the old major version and 6 is where the fixes go.

The tiles tell OpenFreeMap roughly where you're looking, to within a tile of about 8 km across at Walk's zoom, and the IP when something goes wrong. That only starts once the Map tab opens, the Picks tab still sends nothing, and the tab says "Map tiles come from OpenFreeMap, which sees the area you're looking at." The fix for that is a self-hosted Perth extract as Protomaps PMTiles on the same origin, which would also let the worker keep the tiles offline. If OpenFreeMap goes away, the Map tab shows the no-signal message and nothing else breaks. MapLibre needs WebGL, which every iPhone has.

I didn't go with no map, which costs nothing but leaves the distances as text. A simple drawn map of the coast and the river would be tiny and work offline, but with no streets it can't help you find anything, and drawing Perth well is a project of its own. Leaflet with raster tiles is about 40 KB, but raster tiles can't be recoloured for night without CSS filters that turn them muddy, and OpenStreetMap's own tile servers run on donations and can block an app without notice, so it'd need another raster host, and most of those want a key. Self-hosted PMTiles keeps everything first party, but a Perth extract is tens of MB in the Pages site and needs a build step to refresh it, so it's left for later. MapLibre 5 is the easy saving if the first open feels slow.
