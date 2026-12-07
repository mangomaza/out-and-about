# ADR-031: A swipe deck instead of four cards and Shuffle

## Status

Accepted (7 Dec 2026). Amends ADR-007, ADR-011, ADR-021 and ADR-022.

## Context

The first screen was rows of switches and a list of four cards, with Shuffle for four more (ADR-008, ADR-013). It read like a form, and you got through the pills before seeing a place. The redesign (PLAN.md) settled on a swipe deck: one big pick at a time, right to save, left to skip, and Let's go. The ranking stays, since the rounds already give a good mix in a good order.

## Decision

The deck is the `roundsOf` rounds laid end to end (`src/deck.ts`), so the groups stay mixed and nothing comes up twice. Where you are in it is React state only, the keys of the cards that have gone and whether each was saved or skipped. A changed switch, mood or spot starts a new deck. Saving takes a card off the deck and into Saved, and Start again on the end card brings back the skipped ones in the same order.

The swipe is pointer events and CSS variables, with no library (`src/use-swipe.ts`). While it's held, the offset, tilt (up to 8°) and stamps go straight onto the element, so a drag never re-renders React. Past a third of the card's width it flies off, and otherwise it springs back with a `linear()` spring curve. `touch-action: pan-y` leaves scrolling to the browser. Skip, Let's go and Save are buttons under the deck, so every gesture has a button, and the arrow keys do the same. With reduced motion there's no tilt or flying and the next card just appears.

The switches moved into a bottom sheet opened from one line under the title, "Walking · Now · Any price", and the Show select became a sideways row of mood chips with With kids on the front. Saved is a tab with a compact list, and its Share sends the whole list in the round-share link format. Photos ship as a 4:3 crop at 720 px wide, and a CSS soft grade pulls them towards the palette for each look.

## Consequences

You see a real place straight away, big enough for the photo to do some work, and a mood is one tap. Comparing four at once is gone, so "which of these?" in a group chat now means saving a few and sharing the Saved list. Against main on 7 Dec, JS went from 84.80 to 90.55 KB gzipped and CSS from 3.31 to 4.86 KB. Each photo is about 58 KB instead of 34 KB, but a phone only loads the top card's and the next one's.

The list I had was the first alternative, and it's still what a shared link shows, since that's a short list someone picked. Of the three mockups, map first was a full-screen map with the 15 minute walk drawn on it and the cards in a sheet. A map library adds about 200 KB and its tiles need signal, so it'd fall back to cards offline anyway, and it's coming as a tab instead. The tonight guide was a sentence about the evening, mood chips and coloured rows like Catch the sunset and Open late. It's the closest to Visit Perth and the best for planning a weekend, but it's a website you scroll more than an app you use on the street. Its mood chips made it into the deck. Two other places for the switches got turned down. As chips in the mood row, how far, when and price would share one sideways row with what you're after, so most of them would always be off the edge. When as tabs across the top would take a whole row above the deck for something that's usually Now.
