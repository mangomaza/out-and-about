# ADR-058: The deck beside the map

## Status

Accepted

## Context

The app was a phone column even on a desktop. On a laptop I want to see where a pick is as I go through the deck, especially if I'm working out whether it's on the way. Board 6 of the design canvas had three layouts.

## Decision

I picked A. From 64rem, the app keeps its deck and controls in a column on the left and uses the rest of the window for the map it already has. Everything keeps its home. The map follows Picks, Saved or the shared list, and the top card gets the big pin. The map moves to a new top card only when that pin is out of view.

B put the switches in an open sidebar, which would give the filters their own space but move them out of How and when. C turned the deck into a grid, which would make it easier to scan many cards but take away the one-at-a-time flow.

## Consequences

On wide screens the map downloads as soon as the app has picks to show, and the left side keeps working if the map can't draw. On narrow screens Map stays a tab and the browser fetches it when I open it. The size test checks both layouts in both looks.
