# Spec: taps while a card is flying off

## Why

When the top card is let go, or Skip or Save is pressed, it flies off for about 300 ms (`fling` in `src/use-swipe.ts`), and only once it's gone does the next card become `top` in `src/Picks.tsx`. Two things go wrong in that gap.

1. **A tap gets lost.** `fling` returns straight away while `flying.current` is true, so a quick Skip then Save (or Save, Save, or the arrow keys pressed fast) drops the second press. You can see the next card under the flying one, so that's the card you meant.
2. **A double tap on Save unsaves.** `letGo` saves the card as soon as it starts flying, so while it flies it's still `top` and `topIsSaved` is true. A second tap on Save then goes to `toggleSaved(top)` and takes it off the Saved list.

Found on 8 Dec 2026 on the live site: Skip then Save in quick succession saved nothing.

## What to build

The rule: a press during the fly-off is for the card underneath. It's never lost, and it never touches the card that's flying.

1. When Skip, Save, or Left/Right is pressed while a card is flying, the flying card finishes now (the same `finish` that `transitionend` or the backstop calls, so `gone` runs once), and the new press is kept and applied to the next card as soon as it's the top card, with its own fly-off. One press kept is enough. A third press during the second flight works the same way, one card on.
2. The Save button never calls `toggleSaved` on a card that's flying. While it flies, Save is a press for the next card, per rule 1. Once a card has landed and it's the top card again (like a saved card back on the deck after Start again), Save still toggles it the way it does now.
3. Put the choice "what does this press do" in a small pure function in `src/deck.ts`, for example taking whether a card is flying and whether the top card is saved and giving back fly it now, keep it for the next card, or unsave the top card. `use-swipe.ts` and `Picks.tsx` use it. That's what the tests cover, since the repo has no DOM test setup and this job doesn't add one.
4. Reduced motion is unchanged: there's no flight, so every press acts on the top card straight away.
5. Nothing else changes: the drag, the stamps, the spring back, focus moving to the new card and the announcements stay as they are. A drag can't start while a card is flying, as now.

## Tests first (Vitest)

Write these before the code, see them fail, then make them pass, in `src/deck.test.ts` in the style of its existing tests.

- A press with nothing flying flies the top card.
- A Save press while a card is flying is kept for the next card, even when the flying card is saved.
- A Skip press while a card is flying is kept for the next card.
- Save on a landed top card that's already saved unsaves it.
- Keep every existing test passing.

## Docs

- `docs/design.md`: the deck's swipe section gets a sentence on presses during the fly-off.
- No ADR, it's a bug fix.
- Writing style is in the workspace `AGENTS.md` rule 7 (at `/Users/asadmaza/personal projects/AGENTS.md`, since this repo doesn't have its own): casual, no em dashes, none of its listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit, Claude reviews the diff, checks it in a browser and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

Picks sends presses to the rule through useSwipe, so the hook can check the active flight and finish it in the same handler. The tests also cover Right on a saved card because Right keeps the swipe behavior and the Save button on a landed saved card still toggles it.
