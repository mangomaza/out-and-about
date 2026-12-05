# ADR-003: Which places count

## Status

Accepted (decided 8 Nov 2026, the walks part on 2 Dec 2026, nature reserves, zoos and land records on 5 Dec 2026)

## Context

Slice 1 is parks, walks, lookouts and beaches. OpenStreetMap has 2,223 named parks between Joondalup and Rockingham, and most of them are small suburban reserves. Only 203 have a Wikipedia or Wikidata link. There's also no single tag for a walk. On 2 Dec 2026 the same area had 45 named walking route relations, 238 nature reserves and 1,140 named path segments.

## Decision

Parks are `leisure=park` with a name, and one stays in if it's bigger than about 2 hectares (worked out from its outline) or has a Wikipedia or Wikidata link. The threshold gets tuned in P2 against parks I know. Lookouts are `tourism=viewpoint` and beaches are `natural=beach`. Nothing inside a zoo counts. Perth Zoo tags 18 of its enclosures as viewpoints ("Tiger enclosure", "Red Panda") and has a nature reserve called "Perth Zoo Other", and a zoo costs money and shuts at night, so the pull also fetches zoo outlines (`tourism=zoo`) and drops every place inside them. It's a rule about zoos rather than a list of names, so a new enclosure gets caught too. Walks are named route relations tagged `hiking`, `foot` or `walking`, plus named nature reserves (`leisure=nature_reserve`), which have to pass the same size filter as parks. The pull keeps each park's and reserve's outer outline, joined into closed rings, so the filter can work out the size at build time. Holes are ignored, so a park with a lake in it comes out a little bigger than it is, which doesn't matter for a threshold. The first pull with reserves showed that DBCA's imports name a lot of them after land records ("Unnamed WA51385 5(1)(h) Reserve", "Crown Reserve: R 28532"), private conservation covenants, or marine parks and river management areas out in the water. The 5(1)(h) ones are land the Conservation Commission holds for other uses, and they included a winery's farm and a convention centre. So the trim drops reserves with those names and takes the land act purpose off the end of the rest ("Matilda Bay Reserve 5(1)(g) Reserve" ships as Matilda Bay Reserve). That dropped 53 of the 175 reserves that passed the size filter. The same pull had "Monkey - 1st level balcony" as a lookout, which is someone mapping the WA Museum's balconies, so a lookout named after a floor of a building gets dropped too. Anything tagged `access=private` or `access=no` is out at pull time (Alfred Cove Nature Reserve is bird habitat with a path running past it), and since most school ovals and club tracks have no access tag, a park with School, Grammar or Club in its name gets dropped at trim time. That took out a school oval, a grammar school's playing fields and a model buggy club's track.

## Consequences

The picks should be places worth the trip instead of patches of grass, but size is only a stand-in for "good", and a big park can still be dull. A Wikipedia link on its own would miss good local parks, and a hand-picked list would need keeping up forever.

Route relations are a small, mostly hand-made set, and they miss bushland reserves like Bold Park that people go to for a walk. When I checked the P2 ranking on 5 Dec, Walk mode was mostly two parks, so nature reserves came in as walks with the same size filter as parks. A reserve shows up as a walking trail even when it's more a patch of bush with a path through it. Named paths were too broken up and too suburban to use. A few route relations aren't Perth walks at all. The Bibbulmun Track and its camp sites and excursions relations get placed near Albany, and ADR-005 drops them. What looked like a snorkel trail on the first pull runs on footpaths, so it stays.
