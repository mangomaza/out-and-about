# ADR-007: Google Maps first, with an Apple Maps link

## Status

Accepted (decided 5 Dec 2026)

## Context

Tapping a pick should open it in a maps app, where the directions are. The app gets used on my iPhone, where Apple Maps comes built in, but Google Maps is what I actually use for directions. I wanted Google with Apple as the fallback. A website can't check which apps a phone has, though. The usual trick tries Google's app link and switches to Apple Maps a second later if nothing opened, but on a phone without Google Maps, Safari shows an "address is invalid" error first, and it's flaky from a home screen web app.

## Decision

Tapping a pick opens `https://www.google.com/maps/search/?api=1&query=<lat>,<lon>`, which opens the Google Maps app if it's installed and Google's site if it isn't. Each pick also has a smaller Apple Maps link, `https://maps.apple.com/?ll=<lat>,<lon>&q=<name>`, with the place's name on the pin. They're two separate links side by side, since a link can't sit inside another one. Both carry the place's position, never mine.

From a home screen web app, iOS might open the Google link in its own browser sheet instead of the app. If my phone does that, the two swap, so Apple Maps becomes the main tap and Google turns into the small link, since Apple's links always open the app.

## Consequences

It opens what I use, with no error pages, and anyone on an iPhone without Google Maps still has a one-tap way in. The Google link goes by position, so its pin shows coordinates instead of the place's name. Searching Google by name could land on a different Kings Park, which would be worse. Each card has two tap targets instead of one, so the Apple link has to stay big enough to hit.
