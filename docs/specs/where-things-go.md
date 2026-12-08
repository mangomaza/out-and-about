# Spec: where things go

## Why

The Look switch (ADR-055) went into the How and when sheet, under Price, opened from a line about the picks. It works, but it's in the wrong place: Look changes the app, not the picks. Asad's point on 8 Dec 2026 was that the interface has to grow on purpose, with a home for each kind of control, rather than features landing wherever's handy. He looked at the options on the "where things go" design board and picked these on 8 Dec 2026:

- **App things** get an About button, a round (i) at the end of the title row, which opens an About sheet with Look, how picks are chosen and what happens to your location.
- **With kids** moves out of the mood chips into the How and when sheet, as a "Who" row under Price. The chips are then only kinds of thing.
- **The top line** under the title says where you are and the weather only. When lives only on the switch line, so "Tonight" stops showing twice.
- **Ways to get there** on a card go in one "Or by" row at the foot of the card: Train or bus and Apple Maps as two outlined pills. Let's go stays the one-tap main action, and Share stays where it is, on its own.
- **Saved** shows only the switches that change it: the switch line reads "Walking · Now", and its sheet has only How far to go and When.
- **Sheets open with focus on their title**, not a focus ring round Done.

## The model

This goes into `DESIGN.md` as a new section, "Where things go", before Components, and it's the rule from now on:

1. **Where you are.** The line under the title: the suburb and the weather, and Change to pick another spot.
2. **Limits on the picks.** The How and when sheet, opened from the switch line: How far to go, When, Price and Who. The switch line sums them up.
3. **What you're after.** The mood chips, one kind of thing at a time. Nothing else goes in that row.
4. **The picks.** The tabs, Picks, Map and Saved. Each tab shows only the switches that change what it shows.
5. **The app itself.** The About sheet behind the (i). Look lives here, and so does anything else about the app rather than the picks, like install help later.
6. **On a card.** What it is first, then the ways there together. Let's go is the main one, under the deck, and every other way is a pill in the card's "Or by" row.

A new feature names which of these it belongs to before it's built. If none fits, that's a design decision to ask Asad about first, not a new spot on the screen.

## What to build

1. **A shared sheet.** Pull the dialog code that's in `SwitchSheet.tsx` (the `showModal` layout effect, cancel on Escape, closing on a tap on the scrim, the title row with Done) into `src/Sheet.tsx`, along with `Pill`, which moves there and gets exported. Both sheets use it. When it opens, focus goes to its `<h2>` title (give it `tabIndex={-1}`) instead of the browser's pick, Done, and the title shows no focus ring (it isn't something you can press). VoiceOver then reads the sheet's name first. Focus still goes back to whatever opened it when it closes, the way it does now. Leave `SpotPicker.tsx` alone, since focus going to its search field is right.
2. **The About button.** In `App.tsx`'s header, the `<h1>` and a new button share one row, the button at the right end. It's a 40 px round button outlined in 1.5 px `--primary`, with a 44 px tap area, and a Phosphor Info icon (Bold) in `--primary` added to `src/icons/Icon.tsx` the same way as the others. Its accessible name is "About", with `aria-haspopup="dialog"`. It shows on a shared link's page too. Keep the `<h1>`'s ref and `tabIndex={-1}`, since tab switching focuses it.
3. **The About sheet.** A new `src/AboutSheet.tsx` on `Sheet`, titled "About". Its rows use the same label style as How and when:
   - **Look**: the Auto/Day/Night `Pill` that's in `SwitchSheet` now, moved here with its props (`lookChoice`, `changeLook`). Under it in `--text-small` and `--muted`: "Auto is the day look from sunrise and the night look from sunset, by Perth's sun."
   - **How picks are chosen**: "Closest first, taking turns between kinds, so it's never ten parks in a row. Before sunset the beaches and lookouts go up top, and rain, heat or the dark move the outdoor spots."
   - **Your location**: "The picks are worked out on your phone, so where you are stays on it. The Map tab's tiles come from OpenFreeMap, which sees roughly the area you're looking at."

   The body text is `--text-small` in `--ink`. Check those three sentences against the code (`src/look.ts`, `src/ranking.ts`, `src/MapTab.tsx`) and say so in "Changes from the spec" if one isn't true.

4. **How and when.** Remove the Look row. Add a last row, label "Who", with a With kids chip that works the way Free only's does (`change({ withKids: !choices.withKids })`). The sheet takes a `rows` choice or a flag (your call, keep it simple) so that on the Saved tab it shows only How far to go and When.
5. **Mood chips.** Remove With kids and the divider from `MoodChips`, so the row is All, Fresh air, Coffee, Sweet treat, A drink, Dinner, Culture and What's on. Remove the `.moods-divider` CSS if nothing else uses it. With kids still resets to off on every open, the same as now.
6. **The switch line.** `describeSwitches` adds "With kids" as a fourth part when it's on, "Walking · Now · Any price · With kids". On the Saved tab it's only the mode and when, "Walking · Now", since Saved is the whole list whatever the price or kind but When still says what's open (`savedPicks` and the rows use it). Give it the tab or a flag, whichever is simplest. A long line, like "Driving · Next weekend · Free only · With kids", may wrap onto a second line on a 375 px phone with the chevron after the last word. Make sure it wraps cleanly, with the tap area still at least 44 px.
7. **The top line.** Rename `src/where-and-when.ts` to `src/where-and-weather.ts`, with `describeWhereAndWeather` and `speakWhereAndWeather` (and the test file to match). It's the suburb and the weather, "Fremantle · 23° cloudy", with no clock and no "Tonight". The weather still follows the switch: for Tonight it's the evening's forecast and for the weekend it's the days' weather ("Sat 33° · Sun showers"), the same notes `describeWeather` gives now. With no weather it's just the suburb. With no suburb in range it's the weather, and with neither it's "Near you". VoiceOver hears the same with the weather in words, like now. Update the comments that explain the old line.
8. **On a card.** In `PickCard.tsx`, `.pick-links` keeps only Share. Apple Maps and Train or bus move into one row, `.pick-ways`, after the facilities and what's on, before the after line and the photo credit: a small "Or by" in `--text-foot` and `--muted`, then "Train or bus" (with its train icon) and "Apple Maps" as outlined pills, 1.5 px `--primary` border, `--primary` text in `--text-small` at 700, `--radius-pill`, at least 44 px tap height (from padding or the same negative margin trick the lines use, so the card doesn't get much taller). The pills wrap onto a second line if they have to. Same links and accessible names as now. On the deck card and a list card alike. The Map tab's pin card keeps its Train or bus on the label's row; leave it.

## Tests first (Vitest)

Write these before the code, see them fail, then make them pass. Name them for what the app does.

- `src/switch-line.test.ts`: With kids adds a fourth part when on; the Saved form is only the mode and when.
- `src/where-and-weather.test.ts` (renamed from `where-and-when.test.ts`): rework the existing tests for the new line. Now is the suburb and the weather with no clock; Tonight has no "Tonight" in it; no weather is just the suburb; no suburb and no weather is "Near you"; a picked suburb still uses its own name; the spoken line has the weather in words.
- Keep every other test passing. There are no component tests in this repo, so the sheet, button and card changes get checked in the browser by Claude.

## Docs

- New `docs/adrs/ADR-056-where-things-go.md`, in the ADR format in the workspace `AGENTS.md` (Status, Context, Decision, Consequences, about a page). Context: features went wherever was handy, and Look ended up among the filters. Decision: the model above, and each feature naming its home before it's built. Alternatives: for the app's home, tapping the wordmark (nothing says it can be tapped) and a fourth tab (the tabs stop being three ways to see your picks), or dropping the switch (no home needed yet, but someone who wants dark has no way to get it); for With kids, keeping it in the chip row with a tick (one row working two ways); for directions, Let's go opening a chooser (an extra tap on every trip, which is the core of the app).
- `docs/adrs/ADR-055-a-switch-for-the-look.md`: Status gets "Where it lives is amended by ADR-056." Don't rewrite the rest.
- `DESIGN.md`: the new "Where things go" section (the model above, written as prose, not bullets, per the writing style), and update the components it touches: Where and when, Switch line, Switch sheet (rows are now How far to go, When, Price, Who, and Saved's sheet), a new About button and About sheet entry, Chips, Mood chips (no With kids, no divider), Deck card, Pick card (Share alone on the label's row, the Or by row in the order), Links (Apple Maps is now a pill, not a quiet link) and Focus (sheets focus their title).
- `docs/design.md`, `README.md` (line 9 or wherever it lists what's in the sheet) and `docs/interview-notes.md` (add an ADR-056 bullet): match the above.
- Writing style is the workspace `AGENTS.md` rule 7: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit, Claude reviews the diff, checks it in the browser and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

The About ranking copy was adjusted after checking `src/ranking.ts` and `src/switches.ts`. Distance breaks ties within the ranking rules. Picks that start later can move down, the mix depends on what's available, and the sunset boost has a window and can lose to rain. The revised copy describes the mix and says conditions can change the order. The Look copy matches `src/look.ts`, and the location copy matches local ranking and the OpenFreeMap tile requests from the map loaded by `src/MapTab.tsx`.
