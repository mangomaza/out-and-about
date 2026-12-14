# Spec: Try 25 km

## Why

On boards 7 and 8 on 12 Dec, What's on in Armadale at 7:30 pm on a Tuesday had nothing within a drive. The closest event was 18.7 km away and there were eight within 25 km. Show all kinds meant giving up on events. I picked B on board 8 so I could keep What's on and try a longer drive.

## What to build

Try 25 km lives with the widen buttons on the empty card and the end card. From Walk it comes straight after Try Drive. If 15 km finds nothing, or Drive is already on, it can be the only distance button. It has to find at least one pick beyond what Drive at 15 km would find with the same filters. At 25 km the distance buttons are gone.

Count the same way as the other buttons. On an empty card it's the whole result, like "Try 25 km, 8 picks". At the end it's the picks the current deck didn't have, like "Try 25 km, 3 more". Tapping it starts a fresh deck, with Drive on and the other choices left alone. The map fits the same 25 km and keeps Drive's pin groups and directions.

Keep the extra distance in memory until a reload, a fresh open or a change of Walk/Drive. Changing suburb, time, price, mood, With kids or tab keeps it. Going back to Walk and then Drive gives 15 km again. Leave the last remembered Walk or Drive alone while the longer drive is on. A shared list sends its picks and the usual Drive and time, with no extra distance.

The switch line starts with "Driving 25 km". Keep the rest of the wording, including the shorter line on Saved. The cards say "No events or markets within 25 km right now." or "That's all 8 events or markets within 25 km right now." VoiceOver gets the button and count with "by car" after them, the usual new top card announcement on tapping it, and the same switch line and card sentences as on screen.

Keep ADR-006's rough time all the way out, so a place 20 km away reads "20 km · ~39 min drive". Events keep their own times.

## Acceptance tests

- Deal Tuesday evening's What's on from Armadale with eight listings from 18.7 to just under 25 km and one outside. Walk and Drive both give an empty deck. Try 25 km finds eight and the map shows the same eight.
- From Walk, if Drive adds two and the longer drive adds five, offer both in order with counts of two and five. Hide the longer drive on a tie, including zero. From Drive's end card offer just the three extra picks for distance.
- Check the switch line, both card sentences, a longer drive's minutes, keeping the reach through other changes and getting the presets back. Check that sharing still opens an ordinary Drive list.
- Add the empty card with the button and the widened deck to the size test in both looks. Run Vitest, lint, the format check and TypeScript here. Leave the browser run for the separate size check.

## Out of scope

Walk stays at 2 km and ordinary Drive at 15 km. No new controls in How and when, routing service or changes to ranking order or opening hours. Redesign package (a) will look at steps for both walking and driving.

## Changes from the spec

The size test also stops at the end of a 15 km drive to check "Try 25 km, 1 more" after the first pick's gone. That covers the second home for the button and checks the count against a deck that had something in it.
