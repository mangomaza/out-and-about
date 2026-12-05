# ADR-009: Fall back to a second Overpass server

## Status

Accepted (5 Dec 2026, second go added 6 Dec)

## Context

The weekly pull asks `overpass-api.de` for the places (ADR-002). It's a free shared server, and it isn't always there. The first run from Actions got a 502 on 2 Dec, and on the night of 5 Dec it answered 502 or nothing at all for over an hour, right when the P3 data rules needed a fresh pull. PLAN.md said the script would get a retry if the weekly run failed again, and it did. But a retry against the same server doesn't help when it's down for hours, and hammering a struggling free server is the opposite of going easy on it.

## Decision

`scripts/overpass.ts` has a list of servers, `overpass-api.de` first and VK Maps' public instance (`maps.mail.ru`) second, and `fetchFromAny` asks each one in order. If none of them answer, it waits two minutes and goes through the list once more. The first good answer wins. A non-OK status, a timeout or a `remark` (Overpass's way of saying it stopped early) counts as a failure and moves on. If every server fails, the error lists each one's reason and nothing gets written, the same as before. The fetch gets passed in, so the tests use fake servers. The pull job's timeout went from 10 to 20 minutes to fit two goes at both servers.

## Consequences

One server being down, or a short blip on both, doesn't stop the weekly pull, and each server still gets asked at most twice a week. When both are down for longer, like most of the night of 5 Dec, the pull fails without writing anything and last week's data stays live. The second server's data can be a little behind the main one's, but places in Perth barely change week to week, so that doesn't matter. Both are run by volunteers or companies for free, so either could disappear, and then the list needs a new entry. The OSM wiki keeps the list of public instances.

The second go came a night later. Two manual runs on 5 Dec failed in about a second, both servers answering 502 or 504, and earlier that night a retry a few minutes after a 502 had worked, so some of these are short blips. It's one more request per server after a pause, not a loop. I also looked at retrying the same server with a backoff, which keeps asking a struggling server, and at reading a Geofabrik extract of WA with osmium, which never touches Overpass but means a big download and a new tool every week. I checked `overpass.private.coffee` and `overpass.kumi.systems` too, but both answered 500 on 5 Dec.
