# ADR-062: Open data first, with Google Maps as the checker

## Status

Accepted (12 Dec 2026). The Overture places, unnamed lookouts and untyped art are superseded by ADR-063.

## Context

I found no cafés within walking distance of Morley in the app, when Google Maps shows plenty, and asked whether we should just use Google's data. Boards 9 and 10 on the design canvas measured it for all 337 suburbs on 12 Dec. The typical suburb got 3 kinds of thing within a 2 km walk, and 202 suburbs had 3 kinds or fewer. Most of that was our own rules: ADR-012 left out every café, bar, restaurant, museum and market with no opening hours, which was 711 of OpenStreetMap's 975 cafés, and ADR-034 left out lookouts with no name and art with no type. The rest was thin data, since OpenStreetMap is mapped by volunteers and the outer suburbs get less of it.

Google's Places API can't be the source. Its terms ban keeping its data beyond short caching and showing it on a map that isn't Google's, and asking for opening hours puts every call at the Enterprise price. Overture's places (Meta, Microsoft, Foursquare and others, CDLA Permissive 2.0) can be kept and shown anywhere, but they have no hours and some are wrong. To see how wrong, I looked up 48 random places that only Overture has on Google Maps, keeping only my verdicts. 22 were real and open. It went 2 of 11 when Overture was 50 to 70% sure, up to 9 of 12 at 90% and up. Foursquare on its own was 1 of 7, a website said nothing about it, and indoor kinds were 4 of 16, with apartment blocks filed as heritage and a winery 50 km out. Food and outdoor kinds at 90% and up, not Foursquare alone, were 7 of 8. I also counted All the Places, which reads chains' own store lists (CC0). In Perth it has 168 chain cafés, 68 restaurants and 30 bars, and no cinemas, bowling, pools or libraries.

## Decision

The places stay open data. OpenStreetMap is still first, with the rules that throw places away turned off. A place with no hours follows its kind's usual window, taken from the share of mapped places open at each hour (cafés 8 am to 2 pm on weekdays and 9 am to 2 pm at the weekend, my call on board 9), comes after the places known to be open, and says "Hours not listed". Lookouts with no name take the name of what they're in, and named art counts with no type. Overture adds places only for cafés, restaurants, bars, sweet treats, parks and beaches, only at 90% sure or more, never when Foursquare is its only source, and never when OpenStreetMap already has it. All the Places gives real hours to chain cafés, restaurants and bars, and adds the ones the others don't have. Google Maps is only the checker: before the new pull merges, I look up 100 new places in each group (food, outdoor and culture), and each group has to be at least 85% real and open. The verdicts aren't kept in the repo. The coverage numbers run every week in the sources issue (ADR-059), so a bad pull shows as a drop.

## Consequences

Morley goes from 0 cafés in a walk to 15, suburbs with no café in a walk go from 192 to 50, and the typical suburb goes from 3 kinds to 6. More cards say "Hours not listed", and a window can be wrong for a café that opens at 6 am or shuts at noon. The pull gets two more sources, Overture through the DuckDB command-line tool, since the pull job installs no npm packages, and All the Places by range-reading its 3.2 GB zip. Either can fail without stopping the places. The check costs about three hours of browser time before this merges, and a lighter one before big changes after that.

Alternatives: Google's Places API (its terms and price, above). Overture at 70% for every kind, which adds 1,511 cafés but was mostly wrong in the check. Overture at 90% for every kind, which still let through the indoor noise. OpenStreetMap with the rules off and nothing else, which is safe but leaves 92 suburbs with 3 kinds or fewer. All the Places later instead of now, which I turned down because it fixes chain hours straight away for little code. Paying for ATDW, Australia's tourism listings, which has a distributor licence and covers attractions, not cafés.
