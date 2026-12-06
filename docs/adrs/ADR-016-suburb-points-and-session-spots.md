# ADR-016: Ship the suburb points, and keep a picked spot only while the app's open

## Status

Accepted (6 Dec 2026)

## Context

When location's denied, off or times out, the app has nothing to measure from, so it shows a sentence and Try again and that's the end of it. It also can't answer "what's near Fremantle tonight?" when I'm planning from somewhere else. A picker needs a list of Perth suburbs and towns with a point for each. The weekly pull already fetches every `place=suburb`, `place=town` and `place=city` node in the box, to name the unnamed beaches (ADR-003) and give each place its `suburb` for the maps links (ADR-007), and then throws them away, since ADR-005 said keeping about 340 points in the raw file for nine beach names wasn't worth it. Now there's a second use for them.

The other question was how long a picked spot should last. The app is about "near here", so it shouldn't open somewhere I'm not.

## Decision

The pull writes the points into the raw `places.json` on the `data` branch as `suburbs`, as Overpass gives them and one per line like the places. The trim in `scripts/build-places.ts` tidies them for the shipped `public/places.json`: rounded to 5 decimal places like the places, one point per name, sorted by name. When two points share a name it keeps the first, which is the older node, since Overpass gives nodes in id order. The 6 Dec data has no two points with one name among its 337, so that rule is only there so the picker never shows a name twice. Both steps are in `scripts/places.ts`, which the pull already imports, so the pull still only needs `node:` and local files.

The app reads them from `places.json`, which the service worker already caches, so the picker works offline. A pull from before this has no suburbs, and then the app hides the picker: the line under the title stays plain text and the problem card only has Try again.

The search is a plain match in `src/spot.ts`. Names that start with what's typed come first, then names with a word that starts with it, then names with it anywhere, with case, accents and apostrophes ignored, 8 at most.

A picked suburb lives in React state and nowhere else. It stands in for the phone's location until I tap Use my location or the app gets closed, so every fresh open starts from where I am. `?at=` works the same as before underneath it.

## Consequences

It adds 4.4 KB gzipped to `places.json` (52.0 to 56.5 KB, 337 suburbs, 17.8 KB raw), and the JS grows by about 1 KB gzipped (74.99 to 76.03 KB) for the search and the dialog. There's no new request and no new file to cache, and the data branch's weekly diff shows a suburb that moves or gets added the same way it shows a place.

The first pull after this merges is what fills the picker. Until it runs, the deploy ships an empty list and the screen looks the same as before.

A suburb's point is wherever OpenStreetMap put its label, which is usually near the middle but not always on the main street. That's fine for "what's near Fremantle", since the picks within 2 km cover the centre either way.

A separate `suburbs.json` would need its own fetch, its own cache entry and its own failure state, all for 4 KB. A geocoding API like Nominatim or Photon would find any address, but it sends what I type to someone else, needs signal and has usage rules for apps, and the point of this app is no server and nothing leaving the phone. Keeping the spot in `localStorage` like Walk/Drive would make the app open somewhere I'm not, and it'd need some way to notice that and clear it. For two points with one name, keeping the one nearest the places that carry that name would be fairer, but it's more code for something that doesn't happen in Perth today. A fuzzy search library would forgive typos, but 337 names and a short list don't need one, and the word-start step means "fre" still lists East, North and South Fremantle before Alfred Cove.
