# ADR-054: City of South Perth events

## Status

Accepted (7 Dec 2026)

## Context

[ADR-040](ADR-040-council-events.md) left South Perth out when 19 of its 23 cards were library sessions and 12 led to Humanitix. The evening snapshot had enough outings on the City's own pages to bring it in. The Stronger Together Community Expo was coming up on 11 Dec, and the Australia Day ceremony and breakfast and South Perth Sounds were already listed for summer.

## Decision

Give South Perth a small HTML reader. Read the calendar with only the page number in the query, since robots.txt disallows its filters and sort links. Stop when a page has no new links, or after six pages. The featured slides repeat on each page and can also show up among the regular cards. Fetch each distinct City event detail link at most once, with the usual pause. Skip external links and City landing pages, and log what was left out.

Use the shared outing, type and price rules. The ceremony is free to attend, so pass the admission wording to the price rule and leave the optional $7 breakfast out of that calculation. Each day of an all-day run gets its own session in the window. Use the council venue table for the flagpole, the Coode Street corner and the libraries. The Expo uses the same Leisurelife Centre point as Victoria Park.

## Consequences

From the saved pages, the 7 Dec run keeps the Stronger Together Community Expo, free on 11 Dec from noon to 2.30 pm at the Leisurelife Centre. From 20 Jan it keeps the Australia Day ceremony and breakfast, free on 26 Jan from 8 to 11 am at the flagpole. From 15 Feb it keeps South Perth Sounds, free on 20 Feb from 5 to 8.30 pm near the corner of Coode Street and Mill Point Road. Christmas Crafts Corner and the other library drop-ins in the snapshot fall under the usual library program rules.

A test with a representative Victoria Park listing for the Expo confirms that the existing dedupe merges the two copies at the same venue and time. The saved pages only include South Perth's listing.
