# ADR-038: Somewhere to start from outside Perth, or without a location

## Status

Accepted (7 Dec 2026). Opening outside Perth is superseded by ADR-061.

## Context

Out and About only has places in Perth. Open it anywhere else and the deck came up empty with "Nothing within 2 km right now. Out and About only covers Perth for now." and no buttons, since Drive, Tonight and the rest can't find anything 3,000 km away either. The suburb picker was there behind Change on the line under the title, but nothing pointed at it. That's the first thing a recruiter in Sydney or Melbourne sees when they open the link from my CV, so the app's front door was a dead end for the people I most want to see it.

Denying location on a laptop, which plenty of people do for a site they've never been to, got the problem card with Try again and Pick a suburb. That works, but it means knowing a Perth suburb to type.

## Decision

`kmFromPerth` in `src/spot.ts` measures from where OpenStreetMap labels the city, and anything over 60 km counts as outside Perth. Yanchep, Rockingham and the hills are all within about 45 km, and past 60 km nothing could have a place within Drive's 15 km. Outside Perth, the Picks panel is a problem card instead of the deck, saying how far away you are ("You're 3,290 km from Perth, and Out and About only covers Perth for now.", from `describeFarAway`), with Pick a suburb. The tab bar waits the same way it does for a location (`canDeal`), so there's no Map of Sydney with no pins.

That card and the location-off ones also get "Or have a look around" with four suburbs as chips, Northbridge, Fremantle, Cottesloe and Perth, from `starterSpots`. They're picked because each has plenty on at most times of day, a night out, the port and markets, a beach and the city. A tap works the same as picking it from the search, so it's still only for while the app's open (ADR-016), and focus goes to the line under the title, which now names the suburb. A chip only shows when its suburb's in `places.json`.

The wait for a location gets them too. The fix's 15 second timeout only starts once there's permission, and Chrome and Firefox on a laptop leave the question in a bubble by the address bar for as long as it's ignored, so the app could say "Finding where you are..." for good. After 5 seconds with no answer, `Finding` in `src/App.tsx` swaps it for a card saying it's still looking, that the question might be up by the address bar, and Pick a suburb and the four suburbs. On an iPhone the question's a sheet over the page, so it's nearly always answered before then.

## Consequences

Anyone anywhere is one tap from a full deck, and the card's honest about why it can't use where they are. It adds a few hundred bytes to the JS and no data.

The 60 km line is a circle round the city rather than the pull's box, so Mandurah, about 65 km out, gets the card instead of an empty deck, which is what it'd get anyway. The four suburbs are fixed rather than chosen by the time of day. At 3 am every suburb is thin, and the empty deck's own Tonight and This weekend buttons cover that.

I thought about using the deck's empty state for this, adding the chips under the existing sentence. But the switches and the Map and Saved tabs would all still be there doing nothing, and the sentence would still start with "Nothing within 2 km", which reads like the app's broken rather than somewhere else. Opening outside Perth straight on Northbridge, like a demo, would hide that the app's about where you are, and an interviewer checking whether it uses their location would think it doesn't.
