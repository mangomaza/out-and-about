# Spec: the WA Maritime Museum and the Shipwrecks Museum

## Why

`scripts/wa-museum.ts` reads WA Museum Boola Bardip's what's on list (ADR-047). The same site has lists for the museum's two Fremantle sites, and on 7 Dec they had real outings: Maritime Family Movies on Sundays, the Viking-Age After Dark film nights, the Vikings Show, curator's floortalks and the Museum Coffee Club at the Maritime Museum, and a run of tours at the Shipwrecks Museum. ADR-047's last line says they "could go in the same way", and Asad's call to add the museum covers the whole site under the same terms, so it's the same rules: only the name, date, time, place, price, type and a link, with no descriptions or images.

## What to build

1. The reader reads three lists instead of one, each the same way it reads Boola Bardip's now (from the first page, stopping once a page ends with a card whose first day is after the window, up to 8 pages):
   - `https://visit.museum.wa.gov.au/boolabardip/whats-on`
   - `https://visit.museum.wa.gov.au/maritime/whats-on`
   - `https://visit.museum.wa.gov.au/shipwrecks/whats-on`
     Keep one source, `wa-museum`, with the same credit, so nothing in `events.ts`, `fetch-events.ts` or the footer changes. A list that fails logs it and the other lists still count, the way a failed event page is handled now. Keep the one-second pause between requests across all three.
2. `VENUES` gets the two Fremantle sites, keyed by the museum name each card gives (check the saved pages, it was `WA Maritime Museum` and `WA Shipwrecks Museum` on 7 Dec):
   - WA Maritime Museum: the app's own place for it, `way/47121746`, at -32.05473, 115.7389, named "WA Maritime Museum".
   - WA Shipwrecks Museum: OpenStreetMap `way/49736345` ("Western Australian Museum Shipwrecks"), at -32.05714, 115.74248, named "WA Shipwrecks Museum".
     Put the OSM id in a comment above each, like the existing entry. A card at a site that isn't in the table is left out and logged, the way it is now if that already happens, otherwise add that.
3. The existing rules stay as they are: what's a program, runs of days being exhibitions, the start-time note, the end times and cost from the event page. If the new pages show something the rules get wrong (a film night filed as a program, say), say so in "Changes from the spec" rather than widening the rules quietly, unless the fix is plainly right.
4. Rename the top comment and the constants so they don't say the reader is only Boola Bardip's.

## Fixtures

The saved pages from 7 Dec are in `scripts/fixtures/wa-museum/raw/`: the Maritime list (two pages, `maritime-whats-on.html` and `maritime-whats-on-2.html`, the second being `?page=1`), the Shipwrecks list (`shipwrecks-whats-on.html`) and every card's event page, named by the last part of its link. They're 2.6 MB, which is too much for the repo. Work out which ones the tests need (the lists, plus the event pages for the cards that are outings with a session in the window from 7 Dec), cut each down to the parts the reader reads, the way the existing `scripts/fixtures/wa-museum/*.html` are, and move them up into `scripts/fixtures/wa-museum/` with clear names. Then delete the `raw/` folder. The emails and phone number in them are the museum's own, which is fine to keep, but drop them if the cut doesn't need them.

## Tests first (Vitest)

In `scripts/wa-museum.test.ts`, in its style, written before the code and seen failing:

- It reads all three museums' lists, and each event lands at its own museum's point.
- A Maritime Museum outing in the window is kept with its time and price (pick a real one from the fixtures, like a family movie or the coffee club).
- A Shipwrecks tour is left out as a program, the same as Boola Bardip's tours.
- One museum's list failing still keeps the other two's events, and logs which one failed.
- Keep every existing test passing.

## Docs

- ADR-047: an update paragraph at the end of Consequences saying the two Fremantle sites came in on 7 Dec, the same way, with what the first local run kept (counts and an example or two), and drop the "could go in the same way" sentence.
- `docs/design.md`: the museum paragraph says it reads all three lists.
- `PLAN.md`'s Later section: drop the sentence about the Maritime Museum and Shipwrecks Galleries.
- Writing style is in AGENTS.md rule 7: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass, and `raw/` is gone. Don't commit, Claude reviews the diff and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why, and list which fixture pages you kept.

## Changes from the spec

- Museum Coffee Club was the only Fremantle outing with a session from 7 to 17 Dec. Maritime Family Movies start on 24 Jan and the saved Viking-Age After Dark film is on 12 Mar. The Shipwrecks tours have times in their notes but no dated sessions, so the existing rules leave them out. The tests give Highlights Tour a date to check the program filter and add a made-up Shipwrecks talk to check the venue and list failure handling.
- The saved Maritime list ends its first page with the March film, so the December replay stops there. The second list page is kept with the other saved lists.
- The worktree and main checkout had no `AGENTS.md`. The writing follows the guidance quoted above.
- The shared `node_modules` is read-only here. I checked the three TypeScript projects with their build info sent to a temporary directory and ran Vitest with the native config loader and cache off.

The new fixtures kept from 7 Dec are:

- `maritime-whats-on.html`
- `maritime-whats-on-2.html`
- `shipwrecks-whats-on.html`
- `museum-coffee-club.html`
