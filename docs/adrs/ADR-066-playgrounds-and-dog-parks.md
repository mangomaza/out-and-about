# ADR-066: A playground or dog park gets one pin of its own

## Status

Proposed for the redesign on 14 Dec 2026. The app still uses ADR-024.

## Context

If I go to a big park for the playground, I want directions to the swings. Today I get the middle of the park. A playground outside a park or beach that ships gets nothing at all. Of the 1,625 playgrounds in the count, only 114 have a name. Dropping the unnamed ones would lose most of the point of adding them.

## Decision

Give each playground and dog park that passes the [trim](../specs/nine-kinds.md) its own place under Fresh air. Keep its OpenStreetMap id and pin. Merge doubles first. At deploy, use the pin to find the smallest enclosing park and the nearest beach within 250 m, as in ADR-024. Do that after merging the parks and before dropping their outlines.

Keep the link for With kids. A park with a playground still qualifies, even if the playground's outside the search radius. Leave the two promoted kinds off the facilities line on both the park and the beach. The park is still a place in its own right. There's only one playground card and one playground pin, even when both the park and the beach know about it. Don't turn a facility flag back into a place.

Use the real name if there's one. Otherwise use “Playground in Hyde Park”, then “Playground by Scarborough Beach” if there's only a beach, then “Playground near Morley”. Same for dog parks. Directions for those made-up names go by pin.

## Consequences

I'd lose the quick mention on the park card. Keeping it would show the same playground twice in Fresh air, and keeping only the park card would still send me to the wrong end of the park. Dropping the link altogether would break With kids. Two separate playgrounds at opposite ends of a park can still have the same label, so keep their ids and distances separate. Toilets, barbecues and the other facilities stay as they are.
