# Plan

## What it's for

I wanted a quick answer to "what can we do near here tonight?" Most apps for this are a map you scroll around or a list of paid attractions. This one finds where you are and shows 3 to 5 good places nearby, a mix of parks, lookouts, walks and beaches, with a shuffle for more. It gets installed from Safari onto the home screen. It's also a portfolio project, so it gets the full kit: TypeScript strict, ESLint, Prettier, Vitest, CI and ADRs.

## Slice 1

Slice 1 is weekday evenings. It only has parks, walks, lookouts and beaches, so everything's free and there's no budget toggle or "open now" yet. When I checked in Nov 2026, only 19 of the 3,729 named places in Perth had a fee tag and about 10% had opening hours, so OpenStreetMap couldn't do those well anyway.

It's a web app rather than a native one, because that's one TypeScript codebase, location works in Safari and there's no App Store. It uses real data and my own ranking instead of asking an AI each time, which would cost money per use and give a different answer every run. There's no server (ADR-001), the data comes through a weekly build step onto a `data` branch (ADR-002), only some parks count (ADR-003), and linting is ESLint on TypeScript 6.0 (ADR-004).

"Near" is straight-line distance with two presets, about 2 km for a walk and 15 km for a drive, plus a rough minutes estimate. Real travel times need a routing API, which either costs money or means leaning on a demo server. The picks are a mix of kinds, at most one or two of each, closest first, and shuffle swaps in the next best of each kind. Picking the closest overall would give five parks most of the time. Nothing gets saved in slice 1, so there are no accounts.

**P1, the repo and the data (done 2 Dec 2026).** The scaffold, CI, the Pages deploy, and the weekly Action that pulls places from Overpass onto the `data` branch. The first pull got 2,357 places: 2,223 parks, 50 lookouts, 45 walk trails and 39 beaches. Two things were flaky on the first day. Overpass sent a 502 to the first run from Actions, and the first deploy couldn't find the Pages artifact it had just uploaded. Both went through on a rerun. Overpass's main server was down for hours on the night of 5 Dec, so the script now falls back to a second public server (ADR-009). The Pages deploy still fails now and then with "try again later", and the next push sorts it out.

**P2, the logic (done 5 Dec 2026).** Distance, the park filter and the ranking are pure functions with Vitest tests. I wrote the specs and Claude wrote the functions to them, which was my call on 5 Dec, over writing them myself as planned. `distanceKm` in `src/distance.ts` is haversine. `parkHectares` in `scripts/park-filter.ts` flattens each outline around its first point and takes the shoelace area, and `isGoodPark` keeps a park that's over 2 ha or has a Wikipedia or Wikidata link. `pickPlaces` in `src/ranking.ts` takes one of each kind per shuffle round, tops up to 3 with at most 2 of a kind, gives them back closest first and starts over once the rounds run out. The build side got done the same day (ADR-005). `npm run build-places` trims the raw pull in the deploy, so the outlines, the small parks and the three Bibbulmun relations (Overpass places them near Albany) never reach the app. On the 2 Dec pull it ships 988 of the 2,357 places, 857 of them parks, which is 23 KB gzipped instead of 290 KB. The 2 ha threshold still hasn't been checked against parks I know. Over 3 ha would keep 677 parks and over 5 ha 469, so it's an easy change if the picks feel like patches of grass once P3 is running.

**P3, the app (January).** Location, the walk or drive switch, the picks with shuffle, tapping a pick to open it in Maps, the home screen install, and `docs/design.md` and `docs/interview-notes.md`. Slice 1 is done when it's been used for a real outing, by 31 Jan 2027.

## Later

Weekend events and a budget are slice 2. Events mean several messy feeds, duplicates and real prices, plus API keys that have to stay off the phone, so that's when a small backend comes in. Where events come from gets worked out after slice 1. If location's denied, the plan is a plain message instead of a suburb search, and P3 settles it.
