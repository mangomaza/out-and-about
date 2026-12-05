# ADR-009: Fall back to a second Overpass server

## Status

Accepted (5 Dec 2026)

## Context

The weekly pull asks `overpass-api.de` for the places (ADR-002). It's a free shared server, and it isn't always there. The first run from Actions got a 502 on 2 Dec, and on the night of 5 Dec it answered 502 or nothing at all for over an hour, right when the P3 data rules needed a fresh pull. PLAN.md said the script would get a retry if the weekly run failed again, and it did. But a retry against the same server doesn't help when it's down for hours, and hammering a struggling free server is the opposite of going easy on it.

## Decision

`scripts/overpass.ts` has a list of servers, `overpass-api.de` first and VK Maps' public instance (`maps.mail.ru`) second, and `fetchFromAny` asks each one once, in order. The first good answer wins. A non-OK status, a timeout or a `remark` (Overpass's way of saying it stopped early) counts as a failure and moves on. If every server fails, the error lists each one's reason and nothing gets written, the same as before. The fetch gets passed in, so the tests use fake servers. The pull job's timeout went from 10 to 15 minutes to fit two tries.

## Consequences

A night like 5 Dec doesn't stop the weekly pull, and each server still gets asked at most once a week. The second server's data can be a little behind the main one's, but places in Perth barely change week to week, so that doesn't matter. Both are run by volunteers or companies for free, so either could disappear, and then the list needs a new entry. The OSM wiki keeps the list of public instances.

I also looked at retrying the same server with a backoff, which only helps with short blips, and at reading a Geofabrik extract of WA with osmium, which never touches Overpass but means a big download and a new tool every week. I checked `overpass.private.coffee` and `overpass.kumi.systems` too, but both answered 500 on 5 Dec.
