# ADR-061: Starting on Northbridge outside Perth

## Status

Accepted (12 Dec 2026)

## Context

Board 8 on the design canvas showed what happens when you open Out and About in Sydney. The far-away card sits in the left column and the empty map takes up two thirds of a MacBook window. That's the first screen a recruiter outside Perth gets from the link on my CV. The four suburb chips let them get to the picks, but they have to make a choice before seeing what the app does.

## Decision

When the location's more than 60 km from Perth, the deck and the map start from the first of the starter suburbs, which is Northbridge whenever it's in `places.json`. That's at every size, and only when there's no picked suburb or shared round. The line under the title names the suburb and shows the weather there. The deck says "You're 3,290 km from Perth, so here's Northbridge." That answers ADR-038's worry that a recruiter might think the app ignored their location.

Change opens the same suburb search, and Use my location goes back to the starter suburb if the phone is still outside Perth. The app works that out each time it opens. If there are no starter suburbs yet, keep the far-away card. Location off keeps its card for now.

## Consequences

The deck, map and Saved are available as soon as the data loads, with distances measured from the suburb named on screen. The reason takes up a little of the deck's space on a phone, and it's there even when the filters leave no picks.

Option B kept the card and filled the map with four large suburb pins to click. It gave the map something to show but still took a click before any pick appeared. Leaving ADR-038 as it was would keep the empty space and the extra click. Doing it only on desktops would still give a phone in Sydney the card, and two rules for the same location are harder to explain.
