# Nine more kinds of place in Perth

## What the boards can use

I counted these on 14 Dec 2026. Each pair is **within 2 km / within 15 km**. The second number includes the first. I counted places regardless of the time of day. A show still needs a session and a cellar door still needs to be open.

| Kind              | Perth | Mount Lawley |   Morley | Armadale | Fremantle | Joondalup | Rockingham |
| ----------------- | ----: | -----------: | -------: | -------: | --------: | --------: | ---------: |
| Playground        | 1,625 |     22 / 774 | 12 / 631 | 14 / 252 |  23 / 475 |   9 / 314 |   29 / 136 |
| Skate park        |    67 |       1 / 28 |   1 / 25 |   2 / 11 |    3 / 16 |     0 / 6 |      0 / 3 |
| Dog park          |    43 |       4 / 20 |   0 / 19 |    1 / 9 |    2 / 17 |     1 / 5 |      1 / 3 |
| History           |   188 |     11 / 106 |  0 / 100 |    1 / 5 |  56 / 133 |     0 / 0 |      0 / 5 |
| Library           |    55 |       1 / 35 |   1 / 28 |    1 / 7 |    1 / 17 |     1 / 9 |      1 / 4 |
| Cinema or stage   |    46 |       2 / 31 |   1 / 30 |    1 / 3 |    5 / 25 |     0 / 5 |      2 / 2 |
| Brewery or winery |    27 |       2 / 10 |   0 / 18 |    0 / 1 |     4 / 9 |     0 / 1 |      0 / 0 |
| Play centre       |    35 |       4 / 24 |   1 / 24 |    0 / 0 |    6 / 13 |     0 / 2 |      2 / 4 |
| Pool              |    26 |       0 / 15 |   1 / 14 |    0 / 2 |     1 / 7 |     1 / 1 |      1 / 3 |

Mount Lawley starts at Beaufort and Walcott Streets, the mean of the four nodes the two roads share (-31.93446, 115.87217). The others start at the picker points for Morley (-31.89346, 115.90309), Armadale (-32.15227, 116.01475), Fremantle (-32.05341, 115.75862), Joondalup (-31.74308, 115.77212) and Rockingham (-32.28519, 115.74265). I used the app's straight-line `distanceKm`, including a pin right on the limit.

## What I'd check before building it

**Pools are better but still short.** There are 26 now, up from 15, and the full list is at the bottom. Scarborough Beach Pool, Armadale Aquatic Centre, Bold Park Aquatic Centre and the Perth High Performance Centre are all in. A few real ones still aren't, because OpenStreetMap has no named object for them. I searched the Perth box for HBF Stadium, Challenge Stadium, Aquamotion, Craigie Leisure Centre and Warwick Leisure Centre. The first four aren't mapped by name, and Warwick Leisure Centre is tagged basketball and netball with no pool. So Perth has more public pools than the count shows, and the gap is in the map, not the rule. I'd add them by hand from council lists if we keep the kind. Maida Vale Heated Pool and Maylands Waterland are single pins, so check they're still open. Armadale still gets no play centre within 15 km.

**History and drinks are tighter.** The history rule now drops 45 items whose Wikidata type or name says house, residence, school, hospital, factory, barracks and so on, unless the type or name says museum. That took History from 233 to 188 and removed Fremantle Grammar School. 45 might be keen, so check a few, because a heritage hotel or inn can still be fine to visit. Breweries and wineries now need a place to drink: a bar, pub, restaurant, `tourism=wine_cellar` or opening hours, and an office tag or head office name is out. That took the kind from 54 to 27, and Howard Park Wines isn't in the samples any more. I didn't list all 27 names, because that needs another live run.

**Watch the spread.** Fremantle has 67 history places within 2 km and Joondalup has none even at 15 km. Every start gets a library within 2 km. Playgrounds could fill the whole screen anywhere, and 1,511 of them have no name. The five named examples below tell us very little about those. Check a few unnamed pins as well. A campus stage like Atkinson Forum is worth checking for public shows.

## Five to look up for each kind

These are the first five named places in order of the SHA-256 hash of their id. The suburb is `addr:suburb` if mapped, otherwise the nearest picker point. It's a search hint and can be over the boundary. For example the script says Doubleview for Scarborough Library and [the council puts it in Scarborough](https://www.stirling.wa.gov.au/attractions-and-recreation/libraries-and-hubs/locations-and-opening-hours).

| Kind              | Names and suburbs                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playground        | James Cook Playground (Kallaroo), Splash Island (Bullsbrook), Hyde Park Water Playground (North Perth), Versailles Park Playground (Landsdale), Russel Square Public Playground (Northbridge) |
| Skate park        | Dawson Park Skatepark (Forrestfield), Ellenbrook Skate Park (Ellenbrook), Port Kennedy Skate Park (Port Kennedy), Subiaco Skate Park (Subiaco), Daniel Kelly Skate Park (Golden Bay)          |
| Dog park          | Seahaven Enclosed Dog Park (Waikiki), Yarra Vista Dog Park (Jandakot), Newhaven Dog Park (Piara Waters), Nicholson Road Dog Park (Subiaco), Harmony Fields Dog Park (Maddington)              |
| History           | Raffles Hotel (Applecross), Becher Point Wetlands (Port Kennedy), Chesterfield Inn (East Rockingham), Fremantle Synagogue (Fremantle), Strelitz Buildings (Fremantle)                         |
| Library           | City of Perth Library (Perth), Scarborough Library (Doubleview), Seville Grove Public Library (Seville Grove), Mirrabooka Library (Mirrabooka), Maylands Public Library (Maylands)            |
| Cinema or stage   | United Cinemas (Rockingham), New Fortune Theatre (Crawley), Atkinson Forum (Bentley), Quarry Amphitheatre (City Beach), Freo.Social (Fremantle)                                               |
| Brewery or winery | Black Swan Winery and Restaurant (Henley Brook), The Waverley Brewhouse (Cannington), Bright Tank Brewery (East Perth), Phat Brew Club (West Perth), Running With Thieves (South Fremantle)   |
| Play centre       | Quiz Room (Fremantle), Prison Island (Northbridge), Vitaland (West Perth), Crocs Indoor Playcentre (Cannington), Timezone (Baldivis)                                                          |
| Pool              | Beatty Park Leisure Centre (North Perth), Belmont Oasis Leisure Centre (Cloverdale), Claremont Aquatic Centre (Claremont), Arena Joondalup (Joondalup), Bayswater Waves (Embleton)            |

## What counts

Run `node scripts/count-nine-kinds.ts` from the repo. It prints the origins, counts and samples. One Overpass query gets the eight OpenStreetMap kinds, suburb points, street crossing and outlines. It uses the weekly pull's `fetchFromAny` and rejects partial answers. A second later it asks Wikidata once, with the same User-Agent. Both use the app's Perth box, south -32.46, west 115.56, north -31.45, east 116.2. Data from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL) and [Wikidata](https://www.wikidata.org/) (CC0).

For OpenStreetMap take nodes, ways and relations. Use the node or the centre of the bounding box, rounded to five decimal places. A sport can be one entry in a semicolon-separated list. Name checks ignore case and match whole words. The first matching row wins if the one object has two uses.

| Kind              | Chip      | OpenStreetMap tags and exceptions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dog park          | Fresh air | `leisure=dog_park`. Skip “dog beach”. A park that allows dogs doesn't qualify on that alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Skate park        | Fresh air | `leisure=skate_park` or `sport=skateboard` or `sport=skateboarding`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Playground        | Fresh air | `leisure=playground` without `indoor=yes`. Skip Bunnings and McDonald's by name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Library           | Culture   | `amenity=library`. Drop `building=university` and names with toy, school, university, TAFE, medical, little free or library box.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Cinema or stage   | Culture   | `amenity=cinema` or `amenity=theatre`, plus `amenity=arts_centre` with theatre or performing arts in the name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Brewery or winery | A drink   | `microbrewery=yes`, `amenity=winery`, or a pub, bar, restaurant, biergarten or cafe under `amenity` with brewery or winery in its name. Also `tourism=wine_cellar`, or `craft=brewery` or `craft=winery` together with a bar, pub, restaurant or biergarten tag or `opening_hours`. Drop anything with an `office` tag or a head office name. A website alone doesn't count. A pub's `brewery` tag alone only tells us what it pours.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Play centre       | Play      | `leisure` of `indoor_play`, `bowling_alley`, `miniature_golf`, `amusement_arcade`, `escape_game` or `trampoline_park`, or `sport=tenpin`. Also `leisure=playground` with `indoor=yes` unless `access=customers`. Skip playgroup, play group, bowling club and PlayPlace by name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Pool              | Play      | Public aquatic centres and beach pools however they are tagged: `leisure=water_park`, a sports centre, hall, fitness centre or stadium tagged for swimming or containing a pool, a name like aquatic, leisure centre or beach pool, or a `leisure=swimming_pool` with `access=yes`, `fee`, `opening_hours`, `website` or aquatic or centre in the name. A pool inside a sports site's outline counts once, as the site, and several pools on one site are one place. A stadium counts only if tagged or named for swimming (so not the WACA). `access=no` on a council centre is treated as a tagging mistake when it has a website or opening hours. Skip `access=customers`, `training=sport`, lap, wading and diving pools, and names with school, lesson, academy, hotel, resort, swim club, State Swim, Kirby Swim or Carlile Swim, and pools inside hotel or apartment outlines. |

**History goes under Culture.** I couldn't reproduce board 11's 297. The first pass with English Wikipedia only and no end date got 241 distinct items. Allowing any Wikipedia article got 251 before the trim. Four had a dissolution or demolition date (`P576`), leaving 247, and the map checks left 233. The type check then drops 45 more, leaving 188. It reads the item's Wikidata types and its name, and drops a house, residence, school, hospital, factory, barracks or similar unless it's a museum or says it's open to the public. Take the English label if there is one, otherwise the article title. Keep the first surviving point per Wikidata id. Here's the query with the box filled in.

```sparql
SELECT DISTINCT ?item ?point ?name ?end WHERE {
  SERVICE wikibase:box {
    ?item wdt:P625 ?point .
    bd:serviceParam wikibase:cornerWest "Point(115.56 -32.46)"^^geo:wktLiteral ;
                    wikibase:cornerEast "Point(116.2 -31.45)"^^geo:wktLiteral .
  }
  ?item wdt:P1435 ?designation .
  ?article schema:about ?item ; schema:isPartOf ?site ; schema:name ?title .
  FILTER(STRENDS(STR(?site), ".wikipedia.org/"))
  OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) = "en") }
  OPTIONAL { ?item wdt:P576 ?end }
  BIND(COALESCE(?label, ?title) AS ?name)
} ORDER BY ?item ?point ?name
```

## The trim

For both sources drop pins outside the box, on sea islands or inside zoos, schools, kindergartens or childcare grounds. Use the closed outer rings of ways and relations with `tourism=zoo` or `amenity=school|kindergarten|childcare`. For sea islands take `place=island|islet` within 10 m of the coastline. As in the weekly pull, ignore holes. A missing outline can let a private playground through.

For OpenStreetMap, ADR-024 already drops `access=private` and `access=no`. Also drop `access=members`, `members_only`, `permit` or `residents`, `membership=required` and `opening_hours` set to closed or off. The three Fresh air kinds also drop `access=customers`. They can have no name and no hours.

The other five OpenStreetMap kinds need a name. I applied ADR-063's rule to them. Keep a place with hours or a non-blank `website`, `contact:website`, `phone`, `contact:phone`, `contact:facebook`, `contact:instagram` or `wikidata`. Otherwise someone has to have edited it in the last seven years for A drink or four for Culture and Play, including the cutoff day on Perth time.

Keep one per OpenStreetMap type and id. Take named points first, then go in id order. Within a kind, drop a point within 100 m of a keeper with the same name after lowercasing, dropping a leading “the” and stripping punctuation and spaces. Ignore “(large dogs)” and “(small dogs)” on the end so Dianella's two pens count once. For Fresh air also merge within 30 m even without matching names. That catches Daniel Kelly Skate Park's two pins 4 m apart, but can combine two nearby play areas.

## When these become places

[ADR-066](../adrs/ADR-066-playgrounds-and-dog-parks.md) gives each kept playground and dog park its own id and pin. Keep the park and beach links from ADR-024 for With kids and naming, and leave the promoted kinds off the facilities line. A playground counts even if its park misses the size cut.

These are counts by kind. A brewery can already be a pub in the app and a theatre can also be on the heritage register. Don't add the nine totals to today's deck size. Claude can check the samples on Google Maps before the build. Matching against existing cards, opening windows, sessions, the weekly pull, scenes, pins and chips are outside this count. No Overture or chain lists, no app changes and no write to `places.json`.

## Pools that ship

All 26, with the OpenStreetMap id so each can be checked.

| Pool                                   | Suburb              | Id                |
| -------------------------------------- | ------------------- | ----------------- |
| Alkimos Aquatic Recreation Centre      | Alkimos             | way/1587960491    |
| Aqua Jetty                             | Warnbro             | way/200272149     |
| Arena Joondalup                        | Joondalup           | way/36808074      |
| Armadale Aquatic Centre                | Seville Grove       | way/496112813     |
| Bayswater Waves                        | Embleton            | relation/20823445 |
| Beatty Park Leisure Centre             | North Perth         | way/153039329     |
| Belmont Oasis Leisure Centre           | Cloverdale          | way/43380924      |
| Bilgoman Aquatic Centre                | Darlington          | way/1527869942    |
| Bold Park Aquatic Centre               | Wembley Downs       | way/1368224988    |
| Cannington Leisureplex Swim Centre     | Cannington          | node/13832213509  |
| Claremont Aquatic Centre               | Claremont           | way/5722896       |
| Cockburn Aquatic and Recreation Centre | Cockburn Central    | way/483584442     |
| Fremantle Leisure Centre               | Fremantle           | way/30736908      |
| Gosnells Leisure World                 | Thornlie            | way/176628610     |
| Kwinana Recquatic                      | Kwinana Town Centre | way/837781791     |
| Maida Vale Heated Pool                 | Maida Vale          | node/276326721    |
| Maylands Waterland                     | Maylands            | node/325262807    |
| Melville Aquatic Centre                | Booragoon           | way/241496669     |
| Perth High Performance Centre          | Mount Claremont     | way/40726486      |
| Riverton Leisureplex                   | Riverton            | way/204799880     |
| Rockingham Aquatic Centre              | Rockingham          | way/818490583     |
| Scarborough Beach Pool                 | Scarborough         | node/9667564282   |
| Swan Active                            | Beechboro           | way/130578124     |
| Swan Active Ballajura                  | Ballajura           | node/9301983695   |
| Swan Park Leisure Centre               | Midvale             | node/2431830277   |
| Terry Tyzack Aquatic Centre            | Menora              | node/1245764635   |
