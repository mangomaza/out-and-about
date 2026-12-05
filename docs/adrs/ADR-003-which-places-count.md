# ADR-003: Which places count

## Status

Accepted (decided 8 Nov 2026, the walks part on 2 Dec 2026, nature reserves and the zoo on 5 Dec 2026)

## Context

Slice 1 is parks, walks, lookouts and beaches. OpenStreetMap has 2,223 named parks between Joondalup and Rockingham, and most of them are small suburban reserves. Only 203 have a Wikipedia or Wikidata link. There's also no single tag for a walk. On 2 Dec 2026 the same area had 45 named walking route relations, 238 nature reserves and 1,140 named path segments.

## Decision

Parks are `leisure=park` with a name, and one stays in if it's bigger than about 2 hectares (worked out from its outline) or has a Wikipedia or Wikidata link. The threshold gets tuned in P2 against parks I know. Lookouts are `tourism=viewpoint`, except the ones inside a zoo, and beaches are `natural=beach`. Perth Zoo tags 18 of its enclosures as viewpoints ("Tiger enclosure", "Red Panda"), and a zoo costs money and shuts at night, so the pull also fetches zoo outlines (`tourism=zoo`) and drops the viewpoints inside them. It's a rule about zoos rather than a list of names, so a new enclosure gets caught too. Walks are named route relations tagged `hiking`, `foot` or `walking`, plus named nature reserves (`leisure=nature_reserve`), which have to pass the same size filter as parks. The pull keeps each park's and reserve's outer outline, joined into closed rings, so the filter can work out the size at build time. Holes are ignored, so a park with a lake in it comes out a little bigger than it is, which doesn't matter for a threshold.

## Consequences

The picks should be places worth the trip instead of patches of grass, but size is only a stand-in for "good", and a big park can still be dull. A Wikipedia link on its own would miss good local parks, and a hand-picked list would need keeping up forever.

Route relations are a small, mostly hand-made set, and they miss bushland reserves like Bold Park that people go to for a walk. When I checked the P2 ranking on 5 Dec, Walk mode was mostly two parks, so nature reserves came in as walks with the same size filter as parks. A reserve shows up as a walking trail even when it's more a patch of bush with a path through it. Named paths were too broken up and too suburban to use. A few route relations aren't Perth walks at all. The Bibbulmun Track and its camp sites and excursions relations get placed near Albany, and ADR-005 drops them. What looked like a snorkel trail on the first pull runs on footpaths, so it stays.
