# Spec: a script for the showcase shots

## Why

`docs/showcase/` has two sets, the app before and after the redesign on 7 Dec 2026. Both were shot by hand in headless Chrome with the clock and location faked, and nothing was kept, so every reshoot starts from scratch. Since then the app changed in ways neither set shows: the deck beside the map on wide screens with Picks and Saved on the title row (ADR-058), the About sheet with the Look row, the Who row in How and when, the Or by row on cards, the pin card matching the deck card and the shorter line under the title (ADR-055, ADR-056). A recruiter is likely to open the link on a laptop, and the old `17-desktop.webp` is still a phone column.

On 9 Dec Asad picked a new set with only the screens that changed, leaving the 7 Dec before and after pair as it is, taken by a kept script so the next one is one command.

## What to build

`@playwright/test` and `sharp` are already installed. Don't add packages.

1. **`scripts/showcase.ts`**, run as `npm run showcase -- <folder>`, for example `npm run showcase -- docs/showcase/2026-12-every-size`. It uses Playwright's Chromium as a library (`import { chromium } from '@playwright/test'`), not as a test.

2. **The live site, with a fake clock and place.** It opens https://mangomaza.github.io/out-and-about/ by default, with real data, since that's what the other sets show. A `--url` option points it somewhere else, like a local `vite preview`. Geolocation is Northbridge (-31.947, 115.857) with the permission granted. The clock goes through `page.clock.setFixedTime` to the coming Saturday at 6:40 pm Perth time, worked out from today, so the events and weather on the live site cover it. An `--at` option takes an ISO time instead. Block service workers like `playwright.config.ts` does. Don't block other hosts, since photos and the map tiles are the point.

3. **The shots.** Keep them as one list, each entry a file name, a size from `e2e/sizes.ts` (import it, don't copy it), a look and a function that gets the screen ready. Set the look the way `e2e/screens.spec.ts` does, through the `out-and-about:look` key. Touch sizes get `hasTouch` and `isMobile` and a device scale of 2, and mouse sizes get neither and a scale of 1. Use the same selectors and roles the size test uses where it can. The list:

   | File               | Size                | Look  | Screen                                                                              |
   | ------------------ | ------------------- | ----- | ----------------------------------------------------------------------------------- |
   | `01-desktop-day`   | Desktop             | day   | Picks, the deck beside the map with the top card's pin ringed                       |
   | `02-desktop-night` | Desktop             | night | Same                                                                                |
   | `03-macbook`       | MacBook             | day   | Picks                                                                               |
   | `04-macbook-saved` | MacBook             | day   | Saved, after saving the first two cards with the Save button, the map showing those |
   | `05-short-laptop`  | Short laptop window | day   | Picks                                                                               |
   | `06-ipad`          | iPad                | day   | Picks                                                                               |
   | `07-phone-side`    | Phone on its side   | night | Picks                                                                               |
   | `08-iphone`        | iPhone              | day   | Picks                                                                               |
   | `09-iphone-night`  | iPhone              | night | Picks                                                                               |
   | `10-iphone-safari` | iPhone in Safari    | day   | Picks                                                                               |
   | `11-how-and-when`  | iPhone              | day   | The How and when sheet open, with the Who row                                       |
   | `12-about`         | iPhone              | night | The About sheet open, with the Look row                                             |
   | `13-pin-card`      | iPhone              | day   | The Map tab with a pin's card open                                                  |

   Each shot is the viewport, not the full page, so it looks like the screen. Wait for fonts, for the top card's picture to load and, on the map shots, for the map to finish loading, like `mapReady` in the size test. Open a pin the way the size test does, through the pin list with Enter. Scroll to the top before the shot. Turn animations off for the shot.

4. **WebP.** Encode each PNG to WebP with sharp, at the same quality the photos use if `WEBP_QUALITY` fits, and write `<folder>/<file>.webp`. No PNGs left behind. Log each file with its size, and fail with the shot's name if a screen doesn't get ready in 30 seconds.

5. **Lint and types.** `tsc -b`, ESLint and Prettier cover the new file like the other scripts. Keep functions small, and match the style in `scripts/` and `e2e/`.

## Tests

No unit tests. It's a script that drives a browser against the live site, and its output is checked by eye. If the sandbox can't reach the live site or launch the browser, say so in Changes from the spec and Claude will run it.

## Docs

- A short `docs/adrs/ADR-060-a-script-for-the-showcase.md`: the first two sets were shot by hand and nothing was kept, so a script makes the next reshoot one command. It runs against the live site with real data, not the size test's fixtures, because a showcase should show real places, photos and events. The cost is a script that can break when the app's selectors change, which is why it borrows the size test's. The alternatives were by hand again, or screenshots from the size test, which use fixtures with no photos and full-page shots.
- `README.md`: `npm run showcase -- <folder>` with the other commands.
- `docs/design.md`: a sentence where the size test is described.
- Leave the set's own README, the top README's screenshots and `PLAN.md` to Claude, who writes them after looking at the shots.
- Writing style is rule 7 in the workspace `AGENTS.md`: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit. Claude reviews the diff, runs the script, looks at the shots and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

The Node TypeScript config includes DOM types for the code Playwright runs in the page, which waits for fonts and scrolls back to the top.

The live run stopped before the first shot. The sandbox blocked Chromium from starting and couldn't resolve the live site's hostname. The request to retry outside the sandbox failed, so Claude still needs to run the command and look through the WebPs.

Claude ran it from home. The first Saved shot still had every pick's pin on the map, since the pin list changes straight away but MapLibre redraws after it. `mapReady` now waits for the network to go quiet and then 2 seconds, and the Saved shot checks its two pins in the list before that.
