# ADR-005: Trim the places at deploy, keep the data branch raw

## Status

Accepted (5 Dec 2026, unnamed beaches added 6 Dec 2026)

## Context

The weekly pull writes every named park, walk, lookout and beach to the `data` branch, outlines and all. That's 1.26 MB, or 290 KB gzipped, and nearly all of it is park outlines the phone never needs. The park filter (ADR-003) needs those outlines to work out how big each park is, and its threshold was going to get tuned against parks I know. It started at 2 hectares and went to 3 on 6 Dec.

The first pull also had three walks that aren't Perth walks at all. Overpass puts a route relation at the centre of the whole route, so the Bibbulmun Track and its "camp sites" and "excursions" relations come out near Albany, even though they only got pulled in because the track starts in Kalamunda.

## Decision

The data branch keeps the raw pull, and `scripts/build-places.ts` trims it in the deploy, just before `vite build`. It drops walks whose position falls outside the Perth box, then the parks and nature reserves that fail the size filter, the unnamed beaches under 1 hectare or within 1.5 km of a named one, and the reserves that are only land records (ADR-003). It tidies the land act purpose off reserve names, and moves any pin that sits outside its own outline to the nearest corner of its biggest piece, since the middle of a bounding box can miss an L-shaped park or a foreshore strip. Then it merges doubles, since OpenStreetMap often has the same place more than once (Sorrento Beach three times) or splits a big park into pieces (Whiteman Park in three). Places with the same name and kind, or a park and a nature reserve with the same name, become one when their middles are within 4 km or their outlines come within 50 m, chained, so A next to B and B next to C is one place. The park stays if there is one, then a real name over one made up from a suburb, and then the biggest piece. Last of all it strips the outlines and the mark that says a beach's name was made up. The deploy copies the data branch's file to `data/places.json` and the trimmed one goes to `public/places.json`. Locally it's the same two files, with `npm run fetch-places` and then `npm run build-places`.

## Consequences

Retuning the park threshold or adding a rule only needs a redeploy, not another hit on Overpass, and the weekly diffs on the data branch still show every place and outline. The shipped file is 52 KB gzipped before the park filter, down from 290 KB. The cost is one more script and one more step to remember when running it locally.

Filtering in `fetch-places.ts` before it writes was the other option. It's one script fewer, but every threshold change would need a fresh pull, and the outlines would be gone from the history ADR-002 kept the branch for.

For doubles I started with 500 m between middles, but long parks in pieces got through that, like both ends of Bannister Creek 837 m apart, and some Walk rounds showed the same name twice. On the 2 Dec pull, 2 km or touching outlines left no same-name pairs within 5 km, and all 15 extra merges were one place in pieces. The 5 Dec pull split Munday Swamp into two clusters 2.6 km apart and had Woodlupine Brook's park and reserve 3.3 km apart, so the distance went up to 4 km. Every same-name pair left within 6 km after that was one place in pieces except two Memorial Gardens 5.2 km apart, which really are different. Two different parks with the same name within 4 km would now become one, but after the size filter there aren't any.

For the walks I also looked at dropping anything outside the box, but three Quinns Rocks parks sat about 10 m past its old west edge. With the metro box (ADR-003) the only place past an edge is Madora Beach, 900 m into Mandurah, because its outline crosses the south edge, and that's the same trade-off. The walk rule still drops the three Bibbulmun relations, and now Rottnest Island State Reserve too, whose middle is out past Rottnest's east end. A list of relation ids would work too, but every odd route after this would need its own entry. None of the "Marine" and "Sealife" trails turned out to be snorkel trails. They all run along footways and boardwalks, so they stay.

The unnamed coastal beaches get their names at pull time, because the suburb points are only needed for that, and keeping about 340 of them in the raw file for nine names wasn't worth it. Their thresholds are trim time like the park one, so the raw file keeps each one's outline and an `unnamed` mark, and the 1.5 km and 1 hectare numbers can change with a redeploy. A new name format would need a fresh pull. The code from before this doesn't break on the new raw file, but it doesn't trim it right either. On the 6 Dec pull it would ship 1,130 places, with 11 made-up beaches and their `unnamed` marks left in `public/places.json`, and Warnbro Beach and Secret Harbour Beach would move onto unnamed sand up the coast (relations 6934653 and 6934652). So going back to the old code after a pull with the new query means pulling again with the old query too. When a made-up name matches a real one, the merge keeps the real one, so Warnbro Beach and Secret Harbour Beach stay where someone mapped them and not on the bigger stretch of unnamed sand 2 or 3 km up the coast.
