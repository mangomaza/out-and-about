# ADR-007: Google Maps first, with an Apple Maps link

## Status

Accepted (decided 5 Dec 2026, links search by name since 6 Dec 2026, directions since 7 Dec 2026). A walking trail with a start goes there by position since 7 Dec 2026 (ADR-027).

## Context

Tapping a pick should open it in a maps app, where the directions are. The app gets used on my iPhone, where Apple Maps comes built in, but Google Maps is what I actually use for directions. I wanted Google with Apple as the fallback. A website can't check which apps a phone has, though. The usual trick tries Google's app link and switches to Apple Maps a second later if nothing opened, but on a phone without Google Maps, Safari shows an "address is invalid" error first, and it's flaky from a home screen web app.

The first version opened the place's position. That's fine for a beach, but slice 2 brings in cafés, bars and museums, and a café's position opens as a dropped pin instead of the café with its hours, photos and reviews, which is the reason to open it at all. Searching by name was the obvious fix, but a bare name can find the wrong place, since there's a Kings Park in Adelaide too.

## Decision

Both links search by the place's name and suburb, for every kind, as "Cottesloe Beach, Cottesloe, Western Australia". Tapping a pick opens `https://www.google.com/maps/search/?api=1&query=<name>, <suburb>, Western Australia`, which opens the Google Maps app if it's installed and Google's site if it isn't. Each pick also has a smaller Apple Maps link, `https://maps.apple.com/search?query=<name>, <suburb>, Western Australia&center=<lat>,<lon>`. That's Apple's unified Maps URL format from iOS 18.4 ([Apple's docs](https://developer.apple.com/documentation/mapkit/unified-map-urls)), and the place's position goes in as `center` because a search with no centre looks around wherever the phone is. They're two separate links side by side, since a link can't sit inside another one.

The suburb comes from the nearest `place=suburb`, `place=town` or `place=city` point at pull time (Perth's CBD is the only city), the same points that name the unnamed beaches (ADR-003). A place with no real name of its own, which means an unnamed beach that got called "Safety Bay Beach" at pull time, or one with no suburb, goes by position instead, as `query=<lat>,<lon>` for Google and `https://maps.apple.com/place?coordinate=<lat>,<lon>&name=<name>` for Apple. Both links carry the place, never my position.

From a home screen web app, iOS might open the Google link in its own browser sheet instead of the app. If my phone does that, the two swap, so Apple Maps becomes the main tap and Google turns into the small link, since Apple's links always open the app.

## Consequences

It opens what I use, with no error pages, and anyone on an iPhone without Google Maps still has a one-tap way in. A café opens as the café, with its hours, and a park opens with its name instead of a pin in a field. The nearest suburb point isn't always the suburb in the address. On the 6 Dec pull, 73 of the 103 cafés, bars and museums that have an `addr:suburb` tag matched it, and the rest were the suburb next door, like Northbridge for a gallery on a Perth address, which still narrows the search right down. It spells out Western Australia, because "WA" on its own found Midland in Washington state for one café. Apple's search link needs iOS 18.4 or later, so an older iPhone might not find the place. Each card has two tap targets instead of one, so the Apple link has to stay big enough to hit.

Going by position for everything was the first version, and it's still the fallback, but it opens a pin instead of the place. A street address would pin a café down better, and 233 of the 384 that ship have one, but parks, beaches and walks have none, and I wanted one rule for every kind.

## Update, 7 Dec 2026: directions

With the deck (ADR-031), Let's go and the card open directions rather than a search, since by then you've already picked the place and the next thing you want is how to get there. Google's is `https://www.google.com/maps/dir/?api=1&destination=<name>, <suburb>, Western Australia&travelmode=walking|driving`, following the Walk/Drive switch, and a second, quieter Train or bus link under the detail is the same with `travelmode=transit`. Apple Maps stays where it was and uses Apple's older `https://maps.apple.com/?daddr=<the same>&dirflg=w|d`, which works on every iPhone rather than only iOS 18.4 and up. The destination is the same search text as before, an event's venue for an event, and the place's position when the name could land anywhere. None of them has a start, so the maps app starts from wherever the phone is and the link still carries the place and never my position. An event with a listing still opens the listing first, and gets directions through Train or bus and Apple Maps. Share and a shared link keep sending the plain search, since a friend wants the place itself, not a route from where I was standing (`googleDirectionsUrl`, `appleDirectionsUrl` and `shareUrlFor` in `src/pick-details.ts`).
