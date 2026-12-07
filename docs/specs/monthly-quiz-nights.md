# Spec: monthly quiz nights

## Why

The trivia sources (ADR-051, `scripts/trivia.ts`) only keep weekly nights, and log the rest as "not every week". On 7 Dec that log had these Perth ones that happen on a fixed week of the month, so their dates can be worked out exactly:

- Bamboozled: Bar Apothecary, Murdoch, "Last Tuesday of each month @ 6:30pm"
- Bamboozled: Last Drop Elizabethan, Bedfordale, "First Wednesday of the month @ 7pm" (Bedfordale is next to Armadale, which has no weeknight events at all right now)
- Bamboozled: Serpentine Falls Tavern, Serpentine, "First Wednesday of the Month @ 6:30pm"
- Dux Nuts: Secret Harbour Golf Links, Secret Harbour, "Last Thursday of the Month"

Fortnightly ones ("Fortnightly @ 7pm", "Every 2nd Thursday") stay out, since the pages don't say which weeks. "Wed/Thu (seasonal)" stays out too. Drakesbrook Hotel is in Waroona, south of the app's area, so the existing outside-Perth rule should keep dropping it.

## What to build

1. `QuizNight` in `scripts/trivia.ts` gets an optional week of the month alongside `weekday`: first, second, third, fourth or last (pick a clear representation, like `week?: 1 | 2 | 3 | 4 | 'last'`). `sessionsOf` only puts a night with a week on the days in the window that are that weekday's nth (or last) one in their month, in Perth time. Everything else about `sessionsOf` stays the same.
2. A small shared parser in `trivia.ts` for the wording, like `monthlyOf(text)` giving the week and the weekday, or nothing. It should handle "First Wednesday of the month", "First Wednesday of the Month", "Last Tuesday of each month" and "Last Thursday of the Month", plus second, third and fourth, case-insensitive, with or without "each".
3. `scripts/bamboozled.ts`: a line that's monthly becomes a night with that week and weekday and its time from after the `@`, instead of going in `notWeekly`. Check the weekday it says agrees with the day banner it sits under (the reader already tracks that), and if it doesn't, it stays in `notWeekly`. Update the comment above `WEEKLY` and the reference to ADR-051.
4. `scripts/dux-nuts.ts`: the same for a box whose "how often" line is monthly. Its start time comes from the same place a weekly one's does.
5. The log line for what's left out stays "not every week", and now only has the fortnightly and seasonal ones in it.
6. `scripts/trivia-venues.ts` gets three venues, in its style with the source in a comment above each (they aren't in the app's places, so `placeFor` needs them in the table):
   - `Bar Apothecary`: 11/44 Barry Marshall Parade, Murdoch. The closest mapped address is the building at 48 Barry Marshall Parade, `way/1216666073`, at -32.06836, 115.84714.
   - `Last Drop Elizabethan`: OpenStreetMap `node/13460498801`, "Last Drop Elizabethan Pub" on Canns Road, Bedfordale, at -32.14084, 116.03567.
   - `Serpentine Falls Tavern`: 25 Richardson Street, Serpentine, which isn't mapped, so it's the middle of Richardson Street (`way/1339831213`), about 390 m end to end, at -32.3602, 115.9761.
   - `Secret Harbour Golf Links`: OpenStreetMap `way/253553711`, at -32.40804, 115.74912.
     Use the exact venue names the readers produce (check them against the fixtures). If a venue's suburb isn't one of the app's suburbs and so gets called outside Perth before the table's looked at, say so in "Changes from the spec" rather than changing that rule.

## Tests first (Vitest)

Written before the code and seen failing, in the style of the existing trivia tests:

- `sessionsOf`: a first-Wednesday night lands only on the first Wednesday of the month in the window, a last-Tuesday night only on the last Tuesday (pick a window that crosses a month end, like from 24 Dec 2026, so the last Tuesday of December is 29 Dec and the first Wednesday of January is 6 Jan 2027), and a weekly night is unchanged.
- `monthlyOf`: each wording above, a fortnightly one gives nothing, and "Every Monday" gives nothing.
- Bamboozled from its fixture: the Last Drop is a night on the first Wednesday at 7 pm, and "not every week" no longer has it, but still has Haynes Bar & Grill (fortnightly).
- Dux Nuts from its fixture: Secret Harbour Golf Links comes through as a last-Thursday night, and The Hampden Hotel (every 2nd Thursday) is still left out.
- Update the existing tests whose counts change, and keep every other test passing.

## Docs

- ADR-051: an update paragraph saying monthly nights came in on 7 Dec, how the date's worked out, which venues that added and that fortnightly ones still stay out because the weeks aren't given.
- `docs/design.md`: the trivia paragraph mentions monthly nights.
- `PLAN.md` Later: change the sentence about Bamboozled's monthly nights to say they're in.
- Writing style: casual, no em dashes, no words like leverage, robust, comprehensive, seamless.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

- Added four venue entries because the list names four. The suburbs in the local data branch include Murdoch, Bedfordale, Serpentine and Secret Harbour. Waroona is outside the app's suburbs, so the existing rule drops Drakesbrook Hotel.
- Started the year-end test window on 28 Dec so the app's 10-day window includes both 29 Dec and 6 Jan.
- Ran the build check with temporary TypeScript configs that put the build info in a temporary directory, and ran Vitest with the native config loader and cache disabled. The default commands can write under the shared `node_modules` symlink.
