# ADR-013: Shuffle rounds go round groups of kinds

## Status

Accepted (decided 6 Dec 2026)

## Context

ADR-008's rounds take the next place of every kind and top up to 3. With four outdoor kinds that's a good mix, but slice 2 takes it to nine kinds plus events. One of each would be ten picks, far too many for a phone screen, and topping up from the closest would fill a city screen with cafés, since there are 259 of them and they sit close together. The two things I wanted were that outdoor places don't vanish when the cafés move in, and that events can join later without the ranking changing again. ADR-008's rule that Shuffle never repeats a place until it starts over still has to hold.

## Decision

Every kind belongs to one of four groups, in this order: outdoors (parks, walks, lookouts and beaches), food and drink (cafés, ice cream, bars and pubs), culture (museums and galleries) and events. Each group gets one line of what's in range, and inside a group the kinds take turns, the closest of each kind first, then the second closest of each, so the outdoors line goes park, beach, lookout, walk and round again instead of ten parks before the first beach. A round goes round the groups in order, taking the front of each line, until it has 4 picks, with at most 2 of a kind. A line whose front would be a third of its kind sits out the rest of the round. Whatever a round takes comes off its line, the rounds end when every line is empty, and Shuffle goes back to the first one, the same as ADR-008. A round shows closest first. `roundsOf` takes anything with a kind and a position, so events go into the same rounds as places once the screen shows them.

## Consequences

Every group that has something in range gets a slot in every round until it runs out, and the fourth slot goes round again from outdoors. On the 6 Dec data, Walk in Fremantle at 7 pm on a Wednesday starts with Gino's, Beerpourium, Fremantle Writers Walk and Esplanade Park, and Walk in Mount Lawley at 11 am on a Saturday starts with Memorial Gardens, Geláre, Modus Coffee and Forrest Park. Rockingham at 7 pm has no café or bar open within 2 km, so it's all outdoors, as it should be. Adding a kind means adding it to a group, and a new group means one more name in the list.

A fixed slot per group reaches a long way in Drive mode. From Fremantle at 7 pm the culture slot goes to a gallery 15 km away, because nothing nearer is open. I'd rather show one far place than lose the mix, and a far one is easy to skip. Rounds are 4 now instead of topping up to 3, so two of ADR-008's specs changed, the ones that pinned a round at 3. With only parks in range it's still two a round, because of the 2 of a kind cap.

One of each kind per round was too many. The closest overall with a cap per kind loses the outdoors in the city, since the 4 closest are usually cafés and bars. Scoring each place by distance and kind would work, but it's harder to explain and harder to test than a turn order.
