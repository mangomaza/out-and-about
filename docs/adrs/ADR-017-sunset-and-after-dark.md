# ADR-017: Beaches and lookouts first before sunset, and no trails after dark

## Status

Accepted (6 Dec 2026)

## Context

The picks didn't know what time of day it was. At 9:39 pm the app offered me a 28 minute bush walking trail, and at 6 pm on a summer evening a beach facing the sunset was no more likely to come up than a suburban park. Evenings are when I open it most, so that's where it matters. Opening hours already keep shut cafés off the screen (ADR-012), but parks, walks, lookouts and beaches have no hours, so they were always on. Fixing it needs sunrise and sunset for wherever the picks are measured from, worked out on the phone, with no server and no new request (ADR-001).

## Decision

`src/sun.ts` works out sunrise and sunset for a Perth day at a spot with NOAA's solar calculator equations, taking the sun as up while its middle is less than 0.833 degrees under the horizon, which allows for its size and the air bending its light. It runs the sums twice, first with where the sun is at noon and then with where it is at that first guess, and rounds to the minute. Against the Python astral library it's never more than 0.72 minutes out for the CBD on 21 Mar, 21 Jun, 23 Sep, 6 Dec and 21 Dec 2026, or for Two Rocks and Singleton on 6 Dec, and the spec keeps those numbers. `Picks` works the times out for the spot the picks are measured from, the phone's location or a picked suburb, with the same `now` as the picks.

There are two rules, and both are for Now only. From 90 minutes before sunset until sunset (`isSunsetSoon` in `src/switches.ts`), beaches and lookouts come first in the outdoors line. The kinds still take turns like ADR-013 says, but inside each turn the beaches and lookouts go before the parks and walks, each lot closest first. A round shows them at the top too, above the cafés and events, and their cards end with the sunset time, like "0.6 km · ~9 min walk · sunset 7:12 pm". From 30 minutes after sunset until sunrise, `placesFor` leaves walking trails out the same way it leaves out a shut café, and parks, beaches and lookouts stay. Civil dusk in Perth is 25 to 29 minutes after sunset across the year (astral again), so 30 minutes is about when a bush track gets too dark to follow. This weekend doesn't change, since it's about the weekend rather than a time of day, so it keeps its trails and has no sunset order.

## Consequences

At Cottesloe at 6:15 pm on 6 Dec, Drive's first round has Cottesloe Beach with "sunset 7:12 pm" in the outdoors slot instead of Civic Gardens, which is 0.3 km away to the beach's 0.6, and Ocean View Lookout comes in the second round. At 9:45 pm none of the 126 Drive rounds or the Walk ones has a walking trail, while This weekend still shows all 40. In Walk mode there it changes less, because the first round has two outdoor slots and the park and the beach both make it either way.

Because the order only changes inside a turn, a park still gets its turn, so three beaches close by can't push it out of the first round. The first version only changed which places made it into a round and still showed the round closest first, so at Cottesloe at 6:15 pm the beach sat under Civic Gardens. The beach is the point an hour before sunset, so it goes at the top now. The times move on whenever `now` does, which is when the app comes back after 10 minutes or more, so a screen left open across sunset keeps its picks until then, the same as a café that shuts while you're looking. `placesFor` needs the sun times now, so the eight existing `placesFor` calls in its spec got Monday's sunrise and sunset passed in and nothing else about them changed. The JS grew by about 0.8 KB gzipped (76.03 to 76.85 KB).

Weather-aware picks would catch a cloudy sunset or a wet night, but a forecast API needs signal and a request with my rough position in it, and it's one more thing that can fail, so it's not worth it for a hint. ADR-019 got round that later the same night by fetching the forecast in the deploy for five fixed spots, so the phone still sends nothing. A time-of-day score for each kind would work, but like the score ADR-013 turned down it's harder to explain and test than a turn order. Dropping parks after dark too goes too far, since a park with paths and lights is fine at night, and at Cottesloe at 9:45 pm Walk would be down to three beaches. The suncalc package gives sun times too, but it also does moon phases, golden hour and the sun's position, none of which this needs, and the sums are under 100 lines that a test can check against astral, so it isn't worth a dependency.
