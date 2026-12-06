# ADR-001: A static site with no server

## Status

Accepted (decided 8 Nov 2026, built 2 Dec 2026)

## Context

The app needs the good places near wherever you're standing. For slice 1 that's parks, lookouts, walks and beaches in Perth, which barely change from week to week. The whole Perth metro area is small as data goes. On 8 Nov 2026 every named place of every kind came to 3,729 places and 65 KB gzipped. Hosting should cost nothing, and someone's location is about the most personal thing a phone knows.

## Decision

There's no server. The places ship as one JSON file with the app on GitHub Pages, and the ranking runs in the browser.

## Consequences

It's free, there's nothing to keep running, and your location never leaves the phone. The cost is that the whole file downloads on the first visit, and the data can be up to a week old. The raw pull was 290 KB gzipped on 2 Dec because parks carry their outlines, and the trim in the deploy (ADR-005) got what the phone downloads down to about 26 KB. With the cafés, bars, museums and their opening hours in, it was about 52 KB on 6 Dec, and the photos load one at a time as their cards show up.

A Node API with PostGIS was the other real option. It would give proper geo queries, but it's a database for a file under 100 KB, it costs money to host, and it means sending the location to a server. Calling Overpass straight from the browser was out too, because a Perth query takes close to a minute and Overpass's usage policy isn't meant for an app's every visitor. I expected events in slice 2 to bring in a backend to keep their API keys off the phone, but the deploy builds them too (ADR-014).
