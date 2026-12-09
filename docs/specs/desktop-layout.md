# Spec: the deck beside the map on a laptop or desktop

## Why

On a 1440 px screen the app is the 32rem phone column with about 470 px of empty blue either side, and the tab bar floats at the bottom like a phone's. On 9 Dec 2026 Asad picked option A from board 6 of the design canvas (https://claude.ai/artifact/NBFUzxdJdZMRETUQGs6Y97#artboard-Desktop). On a wide screen, the left side is the phone app as it is now, and the map fills the rest. On a laptop you're often planning, and seeing where each pick is while you swipe answers "is it on the way". It reuses the map the app already has, and the deck stays the main thing.

## What to build

1. **When.** From `min-width: 64rem` (1024 px) the page goes wide. Narrower stays exactly as it is, the iPad in portrait included. Keep it to that one breakpoint, in CSS where it can be, and one `matchMedia` hook (`use-wide.ts` or similar) where React needs to know.

2. **The left side.** A column `--page` wide on the left, with `--gutter` padding, holding what the phone shows, in the same order. That's the title row with the (i), where and weather, the switch line, the mood chips, the tabs, then the deck, Saved or the shared list, then the credits. The chips wrap there, since a wide screen nearly always has a mouse (the existing `(hover: hover) and (pointer: fine)` rule), and they still scroll in one row on a touch laptop. The left column scrolls with the page.

3. **The tabs.** Map stops being a tab, since the map's always showing. Picks and Saved move from the fixed bar at the bottom into a two-sided pill under the chips, styled like the Walk/Drive switch (see Switches in `DESIGN.md`), still a `role="tablist"` with arrow keys. There's no fixed bar at the bottom on wide screens. If the window widens while the Map tab is open, it goes to Picks, and the chosen pin and camera stay kept.

4. **The map.** The rest of the width, from the top of the window to the bottom, `position: sticky` so it stays put while the left side scrolls. It's the same `MapView`, with the same styles, rings, pin card, credit line, loading line and Problem boxes. It loads when the page loads on a wide screen, since it's always showing there. It shows whatever the left side shows:
   - **On Picks**, the same picks the Map tab shows now for the mood and switches. The deck's top card is the chosen pin, drawn as the bigger ring, and as the deck moves on, the chosen pin moves with it. If the new top card's pin is outside the view, the map eases to it, but don't move the map when the pin's already in view, or it'll swing about with every swipe. Clicking a pin opens its card on the map, the same as the Map tab. Picks will need to tell App its top card, through a small callback.
   - **On Saved**, just the saved picks, with nothing chosen until you click one.
   - **On a shared list link**, the list's picks.

   When the map can't load (no signal, no WebGL 2), the right side shows the same Problem box the Map tab does, and the left side carries on.

5. **The sheets.** How and when and About open lined up under the left column, as the same bottom sheet, `--page` wide and starting at the column's left edge, so they come up from under what opened them, not in the middle of the map.

6. **Make the size test draw the map.** Right now the test blocks every outside request, so the Map screen only ever reaches "The map needs signal" and the pin card never gets checked. In `e2e/screens.spec.ts`, answer OpenFreeMap's TileJSON (`https://tiles.openfreemap.org/planet`) with a small stand-in that points its tiles at an address the test answers with an empty response. Answer the glyph requests (`/fonts/...pbf`) with an empty response too, and keep everything else outside blocked. The map then draws with no streets but with every pin, so the Map screen opens a pin's card through the hidden pin list and the card gets checked. If one browser still can't draw it headless, because it has no WebGL there, let that browser check the Problem box and say which one in Changes from the spec.

7. **The size test.** `e2e/` has the size test from `docs/specs/size-test.md` (ADR-057). Its screens and checks need to know about wide screens. At the MacBook and Desktop sizes, the map has to be in view beside the deck, the Map tab mustn't be there, and there's no fixed tab bar, so the under-the-bar check applies to the window's bottom edge there. Add a wide Saved screen too. Keep every existing check passing at every size. A test written to pass the new layout is fine, but a test loosened so something broken passes isn't.

## Tests

Unit tests for any new pure logic: whether to ease the map to the new top card (in view or not), and which picks the map gets on each tab. The sandbox won't let Vite open a port, so you can't run `npm run test:sizes` yourself. Write the test changes anyway, and Claude will run them and send back anything that fails.

## Docs

- `DESIGN.md`: in "Where things go", say that on wide screens the map sits beside the left side and shows what it shows, so Map isn't a tab there. Update Map, the tab bar's paragraph and the switch sheet's width. Add the wide screens to "Screen sizes".
- `docs/design.md`: the wide layout, and how the top card reaches the map.
- A new `docs/adrs/ADR-058-the-deck-beside-the-map.md`. The alternatives were the sidebar with the sheet opened out (B) and a grid of cards (C), both on board 6. Say why A won: it reuses the map, keeps the deck, and every home stays put.
- `README.md` if it describes the layout, `PLAN.md` today's entry, and one deep-dive bullet in `docs/interview-notes.md`.
- Writing style is rule 7 in the workspace `AGENTS.md`: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit. Claude reviews the diff, checks it in the browser and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

The wide map starts as soon as the app has a usable Perth location and its pick data. It uses the same starting point as the deck and the phone map. If location is off, picking a suburb starts both.

The size test records the project name when a browser has no WebGL 2. A browser with WebGL 2 must draw the stubbed map and can fail the test if the map cannot load. The browser size suite is left for the review run described above, so the headless WebGL results are pending.

Claude ran the size test. In WebKit, a tap on the hidden pin list landed on the map under it, so the test now opens a pin with Enter, the way the keyboard and VoiceOver do. Checked in Chrome at 1512×797 with the live data: the ring follows the deck on Skip, the sheets open under the left column, and Saved pins only what's saved. Beside an empty Saved list the map no longer says the Picks tab can widen the choices, since the list says nothing's saved.
