# Spec: the map card like the deck's, and every screen size

## Why

Asad asked on 8 Dec 2026 for the Map tab's pin card to match the deck cards, and for the page to work on his MacBook and at other sizes. Claude measured the live site at 14 sizes, from 320×568 to 2560×1440, in day and night, and found four things:

1. **Short screens hide Let's go.** `.deck` has `min-height: 27rem`, so on any screen shorter than about 700 px the action row ends up under the fixed tab bar until you scroll. At 375×667 (iPhone SE), Let's go's bottom is at 641 and the tab bar's top is at 598. At 320×568 they're at 641 and 499, and at a 1280×600 laptop window, 641 and 531. It also hits a 390×844 iPhone in Safari, where the toolbars leave about 664 px.
2. **Tall screens stretch the card.** The deck takes all the height there is, so on an iPad (1024×1366) or a big monitor (2560×1440) the card is 544 px wide and about 1,000 px tall, nearly all picture.
3. **The chips are stuck on a laptop.** The mood chip row scrolls sideways, which is fine with a thumb. With a mouse or a trackpad nothing says there's more, the row stops dead at "Cu", and a mouse wheel can't scroll it.
4. **The map's pin card doesn't match the deck card.** It has Train or bus on the label's row, no Apple Maps and no Share, a plain caps label, a square Let's go and a square heart.

The rest held up. Nothing scrolls sideways at any size, the sheets scroll inside themselves when the screen is short, and the MacBook render (1470×830 and 1512×982) is clean apart from 3.

## What to build

1. **The map card matches the deck card.** In `src/map/MapView.tsx`, the pin card uses the same pieces as `PickCard`, in the same order:
   - the kind label as the deck's pill, outlined in its kind colour with its Phosphor icon in front, like "☕ CAFÉ", with Share at the other end of its row (only where `navigator.share` exists, same as the card);
   - the name and the detail line;
   - the Or by row, with Train or bus and Apple Maps (Apple by the Walk/Drive switch);
   - then Let's go and Save. These stay on the card because the map has no action row under it. Style them like the deck's action row, at the card's size: Let's go a `--radius-pill` button filled `--accent` with its arrow, and Save a round heart button outlined in `--primary` that fills with `--accent` once saved.

   Don't copy markup. Export what `PickCard.tsx` already has (`ShareButton`, `canShare`, and a small `PickWays` component pulled out of the card for the Or by row) and use those in both places, so the next way to get there gets added once. `PinText` gets the Apple Maps link next to `transit`, or the card works it out from `mode`, whichever is simpler. Keep the card's focus and Escape handling as it is. The card gets taller, so check it doesn't cover the map's credit line and that it fits on the map at 375×667.

2. **Short screens.** At 390×664 and 375×667, the whole top card and the action row (Skip, Let's go, Save) must sit above the tab bar without scrolling, and the card's picture must still be at least 80 px tall. Lower the deck's `min-height` to whatever does that. If that alone isn't enough, tighten the header's vertical spacing under a `(max-height: 700px)` query, but keep every tap area at 44 px. Shorter than that (320×568, a phone on its side at 844×390) the page may scroll, but when it's scrolled to the bottom nothing, the action row or the map's pin card included, can be under the tab bar. Put the reasoning in the CSS comment, like the others.
3. **Tall screens.** Cap the deck so the top card is never taller than about 42rem (pick a number and say why in the comment). Anything taller than that has nothing to gain from a bigger picture. The deck stays at the top under the chips, and the space left over goes below the action row, so the credits come up into view. Check 1024×1366, 1920×1080 and 2560×1440. The Map tab can still fill the height, since a taller map is useful.
4. **The chips on a mouse.** Under `@media (hover: hover) and (pointer: fine)`, the mood chips wrap onto as many rows as they need instead of scrolling sideways, with the same gap between rows as between chips, and without the bleed out to the screen's edges. Touch screens keep the one row that scrolls.

## Tests

These are CSS and markup changes, and the repo has no component tests, so Claude checks them in the browser at every size above. If you change `describePin`, add to `src/map/pins.test.ts` that it gives an Apple Maps link by the switch. Keep every test passing.

## Docs

- `DESIGN.md`: the Map paragraph's pin card description (it should now read like the deck card's, and point at it), Mood chips (they wrap on a mouse), Deck (the short and tall limits) and the Links paragraph if it still mentions Train or bus on the map card's label row.
- `docs/design.md`, if it describes the map card or the deck's height.
- No ADR, since this follows ADR-056's rule that every other way there goes in the Or by row.
- Writing style is rule 7 in the workspace `AGENTS.md`: casual, no em dashes, none of the listed words.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass. Don't commit. Claude reviews the diff, checks it in the browser and commits. Add a "Changes from the spec" section at the end of this file for anything you did differently and why.

## Changes from the spec

The top card sets the deck's minimum height from its text and an 80 px picture. This lets a card with extra lines take more room on a short screen without clipping the card or covering the action row.

`canShare` lives in `pick-details.ts` so the React component module only exports components, as the Fast Refresh lint rule expects. The map passes its Walk or Drive mode to `PickWays`, which builds the Apple Maps link for both cards. `describePin` stayed as it was.
