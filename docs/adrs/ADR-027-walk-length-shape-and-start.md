# ADR-027: A walking trail's length, shape and start, worked out in the pull

## Status

Accepted (7 Dec 2026)

## Context

A walking trail's card said "Walking trail · 4 km · ~8 min drive" and nothing about the trail itself. Before I head off I want to know how long it is and whether it brings me back to the car. The maps link searched for the trail's name (ADR-007), which can land anywhere along a trail, and the pin was the middle of the route's bounds, which for Eagle's View is about 2 km from where you start.

160 walks ship. 48 of them are walking routes (`route=hiking`, `foot` or `walking` relations) and the other 112 are nature reserves (ADR-003), which are areas with no route to measure. A route is a list of ways, and only 19 of the 48 have a `distance` tag and 13 a `roundtrip` tag. When there's a tag it often disagrees with the ways. Cockatoo says 17.5 km and its ways add up to 13.7, and Yorgra Track says 0.8 km against 0.26 mapped, so some routes are only partly drawn. OpenStreetMap has a tag for trailheads, but only 2 are mapped in Perth. Car parks are everywhere, about 300 within 150 m of a route's ways.

## Decision

The pull asks for the routes with `out geom` instead of `out center`, so each one comes with its ways, and for the car parks within 150 m of those ways with `out center`. `walkOf` in `scripts/walks.ts` turns a route into a `walk` on the place, in the pull, so the data branch never has to keep the ways. Ways in a side trip role (`alternative`, `excursion`, `approach` and `connection`) don't count.

The length is the `distance` tag when there is one, read as km unless it says m or mi, and otherwise the ways added up, to 0.1 km. A route whose ways come to under 100 m gets nothing, since Byford Sculptures Trail is one 10 m way, and so does a walk that comes out under half a kilometre, since that's nearly always one that's only partly drawn.

The shape comes from the route's ends, meaning way ends that no other way joins, or that an odd number do, and that don't land partway along another way. No ends, or two within 100 m of each other, is a loop. Eagle's View and Little Eagle both stop 61 m short of closing at their car park. Two ends further apart than a quarter of the length is one way. Anything else says nothing about the shape: more than two ends, two ends with a gap that could be a missing piece (Banksia Hill Loop has a 419 m gap in 2.2 km), a route tagged `roundtrip=yes` with its ends far apart, which is out and back or a loop with a gap, and a route whose ways are more than 15% off its tag.

The start is the end nearest a car park within 300 m, or for a loop the point on it nearest one. Without one it's the first end in the route's order, or where a loop's first way starts. The maps links go to the start instead of searching by name, and the pin the distance and ranking use doesn't move.

The card gets "15 km loop", "7.1 km one way" or just "15.8 km" on the same line as a park's facilities (ADR-024), from `describeWalk` in `src/walk-details.ts`.

## Consequences

On the 7 Dec pull 45 of the 48 routes that ship get a length. Fremantle Writers Walk is only nodes and Byford Sculptures Trail is the 10 m way. 9 are loops, 7 are one way and 29 just get a length. Eagle's View reads "15 km loop", Kitty's Gorge "7.1 km one way" and Bush to Beach "15.8 km". The walks add about 3 KB to the shipped `places.json` before gzip, and the pull still took 1 min 32 s, with a 502 from the main server on the way, well inside ADR-009's 4 minutes.

It's only as good as the mapping. Kokoda Track Memorial Walk would have read "0.2 km one way" because only 180 m of it is drawn and it has no tag to check against, which is why anything under half a kilometre gets no line. A loop with a long tail where the tail meets it at a junction can come out as one way. Syd's Rapids is tagged `roundtrip=yes` with its ends 1.8 km apart, so it's most likely out and back and its 1.9 km is one way of it. 47 of the 48 trails the pull measured have a car park within 300 m of the start, so the card doesn't say so, since it would be on nearly every one. The nature reserves still get no line.

Keeping the ways on the data branch and working it out in the trim would make the rules easier to change without a fresh pull, but it's about 2 MB of geometry for 46 lines of text. Moving the pin to the start would make the distance more honest for a long trail, but it would change the rankings and let the Bibbulmun in, since its start is in Kalamunda while its middle is near Albany. Going to the start means a trail opens as a pin in Google Maps instead of Google's own page for it, which is the opposite of what ADR-007 chose for everything else, but a pin by the car park beats a search that can land anywhere along the trail.
