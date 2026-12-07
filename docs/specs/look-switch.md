# Spec: a switch for the look

## Why

Since ADR-030 the app is Sky pool (sky blue, pool teal, coral) by day and Pink Lake (plum, neon pink) at night, and night means dark mode or after sunset. So a phone that's always in dark mode, like mine, only ever sees Pink Lake, and the brand's main look never shows. Asad's call on 8 Dec 2026: the look goes by the sun, not the phone's mode, and there's a switch to pin it.

## What to build

1. **The rule.** `src/look.ts` gets a `LookChoice` type, `'auto' | 'day' | 'night'`. `lookAt(at, choice)` replaces `lookAt(at, prefersDark)`: `'day'` is always day, `'night'` is always night, and `'auto'` is Sky pool from sunrise until sunset and Pink Lake from sunset until sunrise, by Perth's sun the same as now, whatever mode the phone is in. Dark mode no longer has any say.
2. **Remembered.** The choice sticks between opens the way Walk and Drive do. Add `loadLook` and `saveLook` to `src/remembered.ts` in the same style as `loadMode` and `saveMode` (storage as a getter, a `try` for Safari's blocked storage), under the key `out-and-about:look`. Anything missing or unknown loads as `'auto'`.
3. **The hook.** `src/use-look.ts` drops the `matchMedia` subscription and `prefersDark`. `useLook(now, choice)` works out the look and applies it as it does now. `lookNow()` in `main.tsx` reads the stored choice, so the first paint before React is already right. `applyLook` stays as it is.
4. **The sheet.** `SwitchSheet.tsx` gets a last row, labelled "Look", using the existing `Pill` component with Auto, Day and Night. It takes the look choice and a change function as their own props. It isn't part of `Choices`, since it isn't a filter and mustn't go into a shared link or change the deck. Changing it in the sheet flips the page straight away, behind the sheet, the same way the other switches show their change before you close it.
5. **App.** `App.tsx` holds the choice in state, loaded with `loadLook(() => localStorage)`, saves it on change with `saveLook`, and passes it to `useLook`. The line under the title ("Walking · Now · Any price") doesn't change.
6. **Nothing else changes.** The scenes and the map already follow the look through `LookContext`, so leave them alone. Leave `index.html` and the `:root { color-scheme: light dark }` fallback as they are: before JS runs the page follows the phone's mode for a frame at most, which ADR-030 already accepted.

## Tests first (Vitest)

Write these before the code, see them fail, then make them pass. Name them for what the app does, like the existing ones.

- `src/look.test.ts`: rework the existing tests to pass `'auto'` instead of `false`. Replace "is always night in dark mode" with: Auto is day at noon and night at 9 pm; Day is day at midnight; Night is night at noon.
- `src/remembered.test.ts`: the look loads as Auto the first time, comes back as whatever was saved, loads as Auto when the stored value is junk, and loads as Auto and saves without throwing when storage is blocked (follow the existing mode tests).
- Keep every existing test passing.

## Docs

- `docs/adrs/ADR-055-a-switch-for-the-look.md`, in the format in `AGENTS.md` (Status, Context, Decision, Consequences, about one page). Context: a dark mode phone never saw Sky pool, and the redesign's main look is the day one. Alternatives to cover: following the phone's mode only (closest to what apps usually do, but a phone always in dark mode would still never see Sky pool), the sun with no switch (no way out of a blue screen for someone who wants it dark), and leaving it as ADR-030 had it. Mention the switch is the third value ADR-030's Consequences talked about.
- `docs/adrs/ADR-030-...md`: Status becomes "Accepted (7 Dec 2026). Amends ADR-015. The rule for night is amended by ADR-055." Don't rewrite the rest, it's the record.
- `DESIGN.md` (line 3 area), `docs/design.md` (the look section, around line 306, and the theme-color sentence around line 310), `docs/interview-notes.md` (the ADR-030 bullet) and `README.md` (line 9 lists what's in the sheet): say night comes on after sunset, not in dark mode, and that the sheet has Auto, Day and Night.
- `PLAN.md` check 5 ("Switch the phone to dark mode...") becomes: with the phone in dark mode in the daytime the app should be Sky pool; set Look to Night in the sheet and the page and scenes should turn Pink Lake straight away, and it should still be Night after swiping the app away; Auto should turn to Pink Lake after sunset.
- Writing style is in `AGENTS.md` rule 7: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit, Claude reviews the diff and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

- `AGENTS.md` was missing from both checkouts. The ADR and doc edits follow the format and writing guidance quoted above.
- The docs also cover the new row in the sheet's layout description and explain what Look does on a shared round, so those descriptions match the app.
