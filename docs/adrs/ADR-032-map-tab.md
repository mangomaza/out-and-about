# ADR-032: A Map tab with MapLibre and OpenFreeMap

## Status

Accepted (7 Dec 2026).

## Context

Each pick says how far away it is, but a list can't show that three of them are on the same street or which side of the river they're on. A map can. The app has no server and no keys, its main JS is about 91 KB gzipped, and it has to look right in Sky pool and in Pink Lake neon (ADR-030). It also says your location never leaves the phone, so whatever draws the map has to keep that true, or say exactly where it stops being true.

## Decision

A Map tab between Picks and Saved, drawn with MapLibre GL JS 6 on OpenFreeMap's free vector tiles. `scripts/restyle-map.ts` recolours OpenFreeMap's Positron style for day and night and drops the relief and every layer that needs its icon sprite, and the two styles are committed in `src/map/`. The picks go on top as circle layers. They're the same list the deck deals from, after the switches, the mood chip and With kids (`roundsToDeal` in `src/deal.ts`), and the chips stay on the Map tab, so the map filters with them. Tapping one opens a card with Let's go, Train or bus and Save, and Let's go goes through the deck's `openFor`, so it's walking or driving directions by the switch, or an event's listing, the same as on the deck. A list of the pins as buttons does the same job for VoiceOver and keyboards.

MapLibre only comes in through `import()` in `src/MapTab.tsx`, so the main JS grows by about 1.8 KB, the tab and its icons included. It gets a chunk of its own whose name only changes when MapLibre does. The service worker leaves anything only a dynamic import reaches out of the install (`scripts/precache.ts`), caches it the first time the tab opens, and copies it into each new build's cache (`carryOver` in `src/sw/offline.ts`). Tiles aren't cached by the worker. If the code, OpenFreeMap's tile index or MapLibre's worker can't load, or nothing has after 15 s, the tab says "The map needs signal. Your picks are still on the Picks tab." with Try again. A failed tile or range of label glyphs never counts, since MapLibre tries it again and a map with a gap is still useful. MapLibre 6 only draws with WebGL 2, so the tab checks first, and without it says "This browser can't draw the map. Your picks are still on the Picks tab." with no Try again.

OpenFreeMap's terms (read 7 Dec 2026) allow this kind of use with no key or sign-up. The limits are on bulk downloading: an offline download has to be started by the person, at most 3,000 tiles and 50 MB, no more than 4 requests at once, and no other automated collection. It's given as is and can stop without notice. Its privacy page says access logs leave out IPs, error logs can include the IP and the address asked for, logs go after 7 days (30 for a security incident), and it runs on Hetzner in Germany and Finland, possibly through Cloudflare.

## Consequences

The first open near Northbridge on Walk downloads about 450 KB of map code (MapLibre 286 KB, its worker 149 KB, CSS and the app's map code 16 KB) and about 400 KB from OpenFreeMap (four tiles, one range of label glyphs and the tile index), so about 850 KB once. After that the code comes from the worker, and the tiles from the browser's cache while it keeps them, since they have a ten year max-age. MapLibre 5 would be about 175 KB smaller, since it bundles its worker into one script, but 6 is where the fixes go.

The tiles tell OpenFreeMap roughly where you're looking, to within a tile of about 8 km across at Walk's zoom, and the IP when something goes wrong. That only starts once the Map tab opens, the Picks tab still sends nothing, and the tab says "Map tiles come from OpenFreeMap, which sees the area you're looking at." The fix for that is a self-hosted Perth extract as Protomaps PMTiles on the same origin, which would also let the worker keep the tiles offline. If OpenFreeMap goes away, the Map tab shows the no-signal message and nothing else breaks. Offline within an hour of the last open, the browser still has the tile index, so the map comes up with whatever tiles it kept and blank elsewhere rather than the message. WebGL 2 has been in Safari since iOS 15, so the can't-draw message is mostly for old laptops.

I didn't go with no map, which costs nothing but leaves the distances as text. A simple drawn map of the coast and the river would be tiny and work offline, but with no streets it can't help you find anything, and drawing Perth well is a project of its own. Leaflet with raster tiles is about 40 KB, but raster tiles can't be recoloured for night without CSS filters that turn them muddy, and OpenStreetMap's own tile servers run on donations and can block an app without notice, so it'd need another raster host, and most of those want a key. Self-hosted PMTiles keeps everything first party, but a Perth extract is tens of MB in the Pages site and needs a build step to refresh it, so it's left for later. MapLibre 5 is the easy saving if the first open feels slow.
