# Spec: start on Northbridge outside Perth

## Why

Since ADR-038 anyone more than 60 km from Perth gets a problem card instead of the deck: "You're 3,290 km from Perth, and Out and About only covers Perth for now.", with Pick a suburb and four suburb chips. On a phone that's fine. On a laptop it's the card in the left column and an empty map filling two thirds of the window, and that's the first thing a recruiter in Sydney or Melbourne sees when they open the link from my CV. Board 8 on the design canvas showed it on 12 Dec, and Asad's call that day was option A: open straight on Northbridge, with a line saying why, on every size (not just desktops). That reverses the last paragraph of ADR-038, which turned this down because an interviewer would think the app doesn't use their location. The reason line answers that, since it says how far away they are.

## What to build

1. **The stand-in start.** In `src/App.tsx`, when the location is found and `kmFromPerth(location.here)` is defined, and there's no picked suburb and no shared round, the picks are measured from the first of `starterSpots(suburbs)` (Northbridge) as if it had been picked. Do it where `start` is worked out, so `start` becomes `measuredFrom(shared?.at ?? picked ?? standIn, location)`, and `pickedName` uses it too, so the line under the title reads "Northbridge · 25° clear" with Change. Then `canDeal`, the map, Saved and the tab bar all just work, since the start is in Perth. The stand-in isn't stored anywhere and isn't the `picked` state, so every open starts from the phone's location again (ADR-016).
2. **When there's nothing to stand in.** If `starterSpots(suburbs)` is empty (no weekly pull has saved the suburbs yet), keep today's far-away problem card exactly as it is. Location off, denied, failed and the 5 second wait are out of scope and don't change.
3. **The reason line.** `describeFarAway(km, suburb)` in `src/spot.ts` returns "You're 3,290 km from Perth, so here's Northbridge." (same rounding as now). I've left off the board's "right now", since the deck can be set to Tonight or This weekend. App passes that sentence to `Picks` as a new optional prop, `farAway?: string`, and `Picks` puts it first in the `.picks-why` paragraph, with the order line after it in the same paragraph when there is one ("You're 3,290 km from Perth, so here's Northbridge. It's dark, so outdoor spots go last."). When the deck's empty, the same sentence goes before the empty state's own sentence in `.nothing`, so the screen never says "Nothing within 2 km" with no word about where. It's plain text, no new style.
4. **Changing it.** Change on the line under the title opens the suburb search the same as now, and picking a suburb there or tapping Use my location works the same as now. Use my location goes back to the stand-in, since the phone's still far away, and that's fine. Picking another suburb takes the reason line away, because the picks are no longer from a stand-in.
5. **The old card.** `Body`'s far-away `Problem` stays only for case 2. Keep `kmFromPerth` and the 60 km line as they are.

## Tests first

Write these before the code, see them fail, then make them pass.

- `src/spot.test.ts`: rework the two `describeFarAway` tests for the new sentence, still rounding 3,287.4 km to "3,290" and 64.6 km to "65", with the suburb's name in it.
- `e2e/screens.spec.ts`: add a screen called "Far away", with `path: './?at=-33.8688,151.2093'` (Sydney), that checks the deck's top card and Let's go are visible and `.picks-why` contains "You're 3,290 km from Perth, so here's Northbridge." The shared check that the title line says "Northbridge · 25° clear" should pass for it as it is. It runs at every size and in both looks like the other screens, and the layout checks have to pass. On the wide sizes the map should have pins (`.map-list button` count above 0) when WebGL's there.
- Keep every existing test passing.

## The showcase

`scripts/showcase.ts` gets a 14th shot, `14-far-away`, at MacBook size in the day look, opened with `?at=-33.8688,151.2093` on the URL (the `?at=` param wins over the context's geolocation). The `Shot` type can take an optional query string for it. Don't run the showcase, Claude runs it after this merges.

## Docs

- `docs/adrs/ADR-061-starting-on-northbridge-outside-perth.md`, in the format in `AGENTS.md` (Status, Context, Decision, Consequences, about one page). Context: what board 8 showed, two thirds of a MacBook window empty, and that the far-away card is the recruiter's first screen. Alternatives to cover: B, keeping the card and filling the empty map with the four suburbs as big pins to click (still a click before any pick shows), leaving ADR-038 as it was, and doing it only on desktops (a phone in Sydney would still get the card, and two rules for one case is harder to explain). Say why the reason line answers ADR-038's worry, and that location off keeps its card for now.
- `docs/adrs/ADR-038-...md`: Status becomes "Accepted (7 Dec 2026). Opening outside Perth is superseded by ADR-061." Don't rewrite the rest, it's the record.
- `docs/design.md`: the empty states table row "More than 60 km from Perth" (around line 302) and the paragraph after the table (around line 308) say what happens now. `DESIGN.md`'s Deck paragraph (around line 130) gets a sentence on the far-away line in `.picks-why`. `docs/interview-notes.md`'s ADR-038 bullet (line 42) gets ADR-061 added.
- Writing style is in `AGENTS.md` rule 7: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run && npm run test:sizes` all pass. Don't commit, Claude reviews the diff and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

`describeFarAway` takes an optional suburb name so the old card can use the same distance formatting and keep its original wording.

The two wording tests failed before the change as expected. The sandbox blocked the preview server from opening its local port, and the request to run outside the sandbox failed, so the new browser test could not be run before the change.

TypeScript passed with `tsc -p` for each of the app, Node and service worker projects because `tsc -b` could not write build info through the shared `node_modules` symlink. Lint and formatting passed, and all 1,536 unit tests and the Vite build passed with the native config loader. Playwright listed 30 Far away cases across the two looks and the browser size matrix. The size run stopped at preview startup, so browser layout and map pins are still unverified.
