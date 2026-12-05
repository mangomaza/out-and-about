# ADR-008: Shuffle never repeats a pick

## Status

Accepted (decided 5 Dec 2026). How a round is made up was superseded by ADR-013 on 6 Dec 2026, and the rule that Shuffle never repeats a pick still holds.

## Context

The P2 ranking took the nth closest of each kind for shuffle round n, then topped up to 3 with the next closest overall, at most 2 of a kind. That top-up could pull in a place an earlier round had already shown. When only parks are in range, round 0 is the closest park topped up with the second, and round 1 is the second topped up with the closest, so it's the same two parks. On the 2 Dec pull I checked 377 points across Perth, and in Walk mode the first Shuffle showed exactly the same picks at 299 of the 340 points that had any. Walk mode is mostly parks, so it's where this bites.

## Decision

Each kind gets a line of its places in range, closest first. A round takes the front of every line, and if that's fewer than 3 it tops up from the fronts of the same lines, closest first, with at most 2 of a kind. Whatever a round takes comes off its line, so nothing shows twice until Shuffle starts over. The rounds end once every line is empty, and Shuffle goes back to the first round after the last. When there's only one round, everything in range already fits on the screen, so Shuffle is hidden. `roundsOf` gives every round and `pickPlaces` gives round n, wrapping past the end.

## Consequences

Shuffle always shows something new, and with only parks in range it walks through them two at a time. All 8 of the P2 specs still hold, since they never hit the repeat. The last round can be short, down to a single pick, and I'd rather see one new place than a repeat. Parks are most of what's in range, so once the other kinds run out the late rounds are two parks each, which is the at most 2 of a kind rule doing its job. Working out every round costs a bit more than picking one, but Drive mode at 15 km has a few hundred places at most, so it's nothing on a phone.

I also looked at keeping the P2 rule and hiding Shuffle whenever the next round would be the same. That's a smaller change, but in Walk mode there'd often be no Shuffle and only two parks. Shipping it as it was would have meant a button that often did nothing.
