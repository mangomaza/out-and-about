# Spec: an automatic test at every screen size

## Why

On 8 Dec 2026 Asad found that the app was hiding Let's go on short phones, stretching the card on big screens and leaving the chips stuck on his MacBook. He had to ask for it to be checked. On 9 Dec he made it rule 15 in the workspace `AGENTS.md`: every change to how an app looks gets checked at a list of sizes before it's called done, and where a project has an automatic size test, it has to pass. This is that test for Out and About, so a layout that breaks at some size fails CI instead of waiting for Asad to spot it.

The checks Claude did by hand in `docs/specs/viewports.md` are the starting point. That spec has the numbers.

## What to build

`@playwright/test` is already installed as a dev dependency, along with Chromium and WebKit (the sandbox has no network, so Claude did that). Don't add other packages.

1. **Config.** Add `playwright.config.ts` and an `e2e/` folder. Build the app and serve it with `vite preview` through `webServer`, at the `/out-and-about/` base like the real site. Add `"test:sizes": "playwright test"` to `package.json`. Vitest must keep running only the unit tests, so exclude `e2e/` from it. `tsc -b`, ESLint and Prettier have to cover the new files. Add `test-results/` and `playwright-report/` to `.gitignore`.

2. **Fixed data, fixed time, fixed place.** CI can't fetch the live data, and the picks change every hour. So commit small fixtures in `e2e/fixtures/`: a `places.json` of about 40 places round Northbridge and the city with every kind in it, an `events.json` with a few events (one with a long name and a price, like "Live music · from $12.50"), and a `weather.json`. Use the same shapes the app reads now (look at the types and at `scripts/build-places.ts`, `fetch-events.ts` and `fetch-weather.ts`), and make the event and weather times line up with the fixed clock. Serve them by routing those three requests in the test. Pin the clock with `page.clock` to a Wednesday at 5:30 pm Perth time in December 2026, and set geolocation to Northbridge (-31.947, 115.857) with the permission granted. Leave photos out of the fixtures so the drawn scenes show. Abort every request to another host, the map tiles included, so a run never depends on the internet.

3. **The sizes.** Keep them in one list in one file, like `e2e/sizes.ts`, so a new size is one line:

   | Name                | Size      | Input |
   | ------------------- | --------- | ----- |
   | Small phone         | 320×568   | touch |
   | iPhone SE           | 375×667   | touch |
   | iPhone in Safari    | 390×664   | touch |
   | iPhone              | 390×844   | touch |
   | Phone on its side   | 844×390   | touch |
   | iPad                | 820×1180  | touch |
   | Short laptop window | 1280×600  | mouse |
   | MacBook             | 1470×956  | mouse |
   | Desktop             | 1920×1080 | mouse |

   Touch means `hasTouch` and `isMobile`, so `(pointer: coarse)` and `(hover: none)` match and the chips scroll in one row. Mouse means neither, so they wrap. Run every size in Chromium, and the touch sizes in WebKit too, since Asad's iPhone is Safari. Run each in Day and in Night, set the way the Look switch saves it (find the storage key in the code).

4. **The screens.** At each size and look, check these, also kept as a list so a new screen is one entry:
   - Picks, with the deck showing.
   - The How and when sheet, open.
   - The About sheet, open.
   - Map, with a pin's card open. If opening a pin doesn't work headless, because the pins need WebGL, check the Map tab without the card and say so in Changes from the spec.
   - Saved, with two picks saved first through the app's own storage.
   - A shared list link, the `?saved=` kind (look at how the app reads one).

5. **What fails the test.** On every screen:
   - **Nothing runs off sideways.** `document.documentElement.scrollWidth` is no more than the window's width.
   - **Nothing hides under the tab bar.** With the page scrolled to the bottom, no button or link sits under the fixed tab bar. That includes the action row and the map's pin card.
   - **No clipped words.** No button, link, chip, tab or heading has text wider than its box, unless it's meant to end in an ellipsis (`text-overflow: ellipsis`).
   - **Taps are big enough.** On touch sizes, every button, link, chip and tab has a tap area at least 44 px tall and 44 px wide. The app already promises this, through padding or negative margins in places, so measure the element's own box. If something can't pass for a good reason, like an inline link in a line of text, leave it out by a selector with a comment saying why.
   - **Sheets fit.** An open sheet sits inside the window, and anything that doesn't fit scrolls inside it.

   And on Picks:
   - **Let's go shows without scrolling** wherever the window is at least 664 px tall: the whole top card and the action row (Skip, Let's go and Save) sit above the tab bar. Shorter windows can scroll.
   - **The picture keeps at least 80 px.**
   - **The card is never taller than 42rem.**

   Say in each check's failure message which size, look and screen failed and by how many pixels, like "iPhone SE, Night, Picks: Let's go ends 43 px under the tab bar".

6. **Screenshots.** Save a full-page screenshot of every size, look and screen into `test-results/sizes/`, named like `iphone-se-night-picks.png`, pass or fail. They aren't compared with anything. They're there so Claude and Asad can see every size at a glance.

7. **CI.** Add a `sizes` job to `.github/workflows/ci.yml` beside `check`: `npm ci`, `npx playwright install --with-deps chromium webkit`, then `npm run test:sizes`. Upload `test-results/` as an artifact named `sizes` whether it passes or fails, kept for 14 days. Keep the job under 10 minutes.

## Tests

The test itself is the work. Run `npm run test:sizes`. If the sandbox won't launch the browsers, say so in Changes from the spec and Claude will run it. If a check fails on the app as it is now, don't loosen the check to make it pass. Leave it failing, and write down which check, at which size, and what you saw.

## Docs

- `DESIGN.md`: a short "Screen sizes" section near "Where things go". It should list the sizes and say what the test checks at each, so rule 15 has somewhere to point. Say that a new screen goes in the test's list.
- `docs/design.md`: a paragraph on how the size test works, covering the fixtures, the pinned clock and the blocked network.
- A new `docs/adrs/ADR-057-a-test-at-every-screen-size.md`. It covers why Playwright and not Vitest's browser mode. It covers why it checks measurements and not screenshot comparisons, since fonts and rendering differ between Macs and CI, so pixel diffs flake. And it covers why the fixtures are committed and not the live data.
- `README.md`: `npm run test:sizes` with the other commands.
- `PLAN.md`: a line in today's entry, and in the iPhone checks note that the automatic test now covers sizes, so the hand checks there are only for things a test can't judge.
- `docs/interview-notes.md`: one deep-dive bullet.
- Writing style is rule 7 in the workspace `AGENTS.md`: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass, and `npm run test:sizes` runs. Don't commit. Claude reviews the diff, runs the size test, looks at the screenshots and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why, and list any check that fails on the app as it is.

## Changes from the spec

The app shares a Saved list with `?picks=`, `at`, `mode` and `when`. The test uses the app's link builder to open that format. Screenshots go in browser subfolders of `test-results/sizes/` so Chromium and WebKit can both use the same filename.

The Map test uses the accessible pin list when the map can start. If WebGL or the blocked tile index stops it from starting, the test measures the Map tab's error state. The pin card needs a rendered map to be checked.

The sandbox refused Vite's localhost bind and the escalation request was rejected. The browser checks could not run here, so app layout failures and screenshots are still unverified.

The Kwinana unit test also needed a fixed clock. Its fixture expected a recurring event's 8 Dec session to fall inside the fetch window, but on 9 Dec the next session was in January. The test now runs on 7 Dec, the date its fixture expected. The council fetch code is unchanged.

Claude ran the test and broke the layout on purpose to check that it fails. Chromium's `isMobile` zooms out to fit a page that's too wide, and that stretches `innerWidth` and `innerHeight` to match, so a page 65 px too wide passed. `e2e/layout.ts` now measures against the size the test set. With that fix, a 420 px wide title row and the old 27rem deck both fail at the iPhone SE size, and all 180 cases pass on the app as it is.
