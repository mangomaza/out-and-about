# ADR-063: Recently mapped places only, after the Google check

## Status

Accepted (13 Dec 2026). Supersedes the Overture places, unnamed lookouts and untyped art in ADR-062.

## Context

ADR-062 said the new pull only merges if a Google Maps check finds at least 85% of its new places real and open in each group. Claude ran it on 13 Dec against the 12 Dec build, 258 places, and every group missed. Food was 75 of 100, outdoor 57 of 100 and culture 45 of 58.

Overture did worst, at 70 of 111. Its food was 23 of 39, with restaurants at 1 of 7, and the three places it had from Microsoft were all closed. Its parks were 37 of 56 and beaches 10 of 16. Nine were pinned in the wrong place, most of them 15 to 500 km out, like Alkimos Beach in Tuart Hill and Kalbarri National Park in Northbridge, and six weren't parks or beaches at all, like a hotel, an indoor playground, a housing estate and a boat yard. Overture's confidence didn't separate them, since the misses were 0.90 to 1.00 like the rest. Keeping only Overture parks that sit inside an OpenStreetMap park or reserve got to 32 of 38 and still let Walyunga Park through, 32 km out.

OpenStreetMap's places with no hours did better but not well enough, with food at 50 of 59 and culture at 45 of 58. Most of their misses were closed, and more than half of those hadn't been edited in OpenStreetMap since 2018. Unnamed lookouts were 6 of 20 and named art with no type 1 of 5. Google doesn't list most viewpoints and statues, so the check is harsh on those, but there's no cheap way to know they're there.

## Decision

Overture is out for every kind, so the pull drops DuckDB and the Overture extract. A café, restaurant, bar or sweet treat from OpenStreetMap with no hours stays only when it has a website, phone, social link or Wikidata id, or someone edited it in OpenStreetMap within the last seven years. A museum, gallery, market, zoo or aquarium with no hours gets the same rule with four years. On the check's sample that keeps food at 47 of 52 and culture at 42 of 47, and only throws out 6 real places across both. A three year window scored about the same but threw out 19. Places with hours are unchanged. Lookouts need a name and art needs a type again, the way ADR-034 had it. All the Places stays (2 of 2), and so do the usual window and "Hours not listed". The windows were fitted on this sample, so food's recheck draws places that weren't in it. Culture's sample was every new culture place, so its 42 of 47 is the real share, not an estimate.

## Consequences

Coverage falls back from the 12 Dec build but stays ahead of what's live. Run over that build, the rules keep 3,447 places instead of 5,384 (1,732 live). Morley has 4 cafés within a walk instead of 16 (0 live), 97 suburbs have no café within a walk instead of 50 (192 live), 58 have no park within a walk instead of 46, and the typical suburb has 4 kinds within 2 km instead of 6 (3 live). The pull is simpler without DuckDB, the credit line loses Overture, and places.json shrinks. The pull needs edit dates from Overpass (`out meta`), which makes its answer bigger, and an edit date counts any edit, a bot's included. A real café with no website that nobody's touched in seven years drops out.

The real pull with these rules on 13 Dec dropped 248 places with no hours (88 cafés, 90 restaurants, 53 bars, 6 sweet treats and 11 in culture) and ships 3,497. Morley has 5 cafés within a walk, 93 suburbs have no café in a walk, 58 have no park, and the typical suburb has 4 kinds within 2 km. The recheck passed every group. Food drew 100 places that weren't in the first check and got 44 of the first 50, so it went on to all 100 and got 86. Outdoor was 11 of 11, and culture kept its 42 of 47. Food's misses were 7 closed, 5 replaced by another business and 2 Google doesn't know. The check also found All the Places naming some chain branches by their suburb, like "Canning Vale" for a Zarraffa's, so every chain branch now takes the chain's name.

Alternatives: keeping Overture's cafés and bars, which came to about 84% and would likely fail the recheck. Overture parks only inside an OpenStreetMap park, which got 32 of 38 but still let through a park 32 km out. Checking lookouts and art by eye on satellite or Street View, which costs a lot of browser time for kinds that matter less. One three year window for both groups, which threw out 19 real places for about the same score. Needing hours again for culture, which adds no new culture places at all.
