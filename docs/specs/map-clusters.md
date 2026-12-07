# Spec: the map groups crowded pins

## Why

With Drive on, the Map tab gets every pick within 15 km after the switches and chips, which is hundreds of places. Zoomed out to show the whole drive, the pins sit on top of each other in one solid blob, so you can't tell one from another or tap the one you want. Walking (2 km) is mostly fine, and it should stay looking the way it does now.

## What to build

Use MapLibre's own GeoJSON clustering, so there's no new dependency.

1. In `withPins` in `src/map/map-style.ts`, the `pins` source gets `cluster: true` with a `clusterRadius` around 40 and a `clusterMaxZoom` around 14, so a walk's view (about zoom 14 and up) mostly shows single pins and a drive's view shows groups. Tune the two numbers by looking, and say what you settled on in the ADR.
2. The chosen pin never hides in a group. Take it out of the clustered `pins` source and put it in a source of its own, `pin-chosen`, which isn't clustered, and point the `pin-chosen` layer at it. The halo for the chosen pin follows it.
3. A group is drawn as a circle with the look's ring colour (`PIN_COLOURS[look].ring`) as its fill, a stroke in the map's background colour so it stands apart from neighbours, and the count on top with a `symbol` layer: `text-field` is `['get', 'point_count_abbreviated']`, `text-font` is `['Noto Sans Bold']` (the only font the committed `day.json` and `night.json` styles use, so the glyphs are already there), and a text colour with at least 4.5:1 contrast on the ring colour in both looks. The circle grows a little with the count (a `step` on `point_count`, three sizes is plenty). The single-pin `pins` layer and the halo filter to `['!', ['has', 'point_count']]`, so groups don't get a kind colour or a pin halo.
4. Both looks have the same layers, the same as now (there's a test for it).
5. Tapping a group zooms in to where it breaks apart: `getClusterExpansionZoom(cluster_id)` on the `pins` source, then `easeTo` its centre at that zoom. Tapping a single pin still opens its card, as now. Put the "what did this tap hit" choice in a small pure function in `src/map/pins.ts` or `map-style.ts` (closest feature wins, and it says whether it's a group with its id and centre, a pin with its id, or nothing), so it can be tested without a map, and have the click handler in `MapView.tsx` use it. The group layers go in `PIN_LAYERS` so the tap query finds them.
6. Nothing else changes: the list of pins for VoiceOver and keyboards still lists every pick, choosing from the list still opens the card and eases to it, and the camera and range behaviour stay as they are.

## Tests first (Vitest)

Write these before the code, see them fail, then make them pass. Name them for what the map does, in the style of the existing `src/map/map-style.test.ts`.

- The pins are grouped when they're crowded (the `pins` source has `cluster: true`).
- The chosen pin is never in a group: it's in its own source and not in the grouped one.
- A group shows how many places are in it, in a font the committed styles already have (check `Noto Sans Bold` is a `text-font` in both `day.json` and `night.json`).
- A group's count is readable in both looks (contrast at least 4.5:1, there's probably a contrast helper in the repo already, look before writing one).
- The tap choice: a tap on a group gives the group, a tap on a pin gives the pin, the closest wins when both are under the finger, and a tap on nothing gives nothing.
- Keep every existing test passing, and update any that assumed the old single source.

## Docs

- `docs/adrs/ADR-053-map-groups-crowded-pins.md`, in the format in `AGENTS.md` (Status, Context, Decision, Consequences, about one page). Alternatives to cover: capping the map to the first few rounds (hides places the list has), shrinking pins as you zoom out (still a blob at 15 km), and a clustering library like supercluster (MapLibre already has it built in).
- `docs/design.md`: the Map tab section gets a sentence or two on groups.
- `docs/interview-notes.md`: one deep-dive bullet.
- Writing style is in `AGENTS.md` rule 7: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit, Claude reviews the diff and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

Clustering is on for Drive only. In a 390 px-wide preview with raw central Perth places, the 2 km view opened near zoom 12 and grouping at that zoom left 3 single pins out of 291 places. Walk keeps its individual pins at every zoom. Drive uses the proposed 40 px radius and maximum cluster zoom of 14.

I compared radii using an offline pin preview built from MapLibre's installed clustering engine and the local raw places. The preview covers pin spacing and counts with the two map colours. A live browser check over OpenFreeMap tiles and glyphs is still pending.
