# ADR-034: Restaurants for dinner, markets, public art and the zoo

## Status

Accepted (7 Dec 2026)

## Context

The redesign's "More kinds" call was markets, public art, the zoo and the aquarium, and restaurants for dinner. Each one has to fit the four groups the rounds go round (ADR-013), the Free only switch, the weather rules and the after line (ADR-020), and each needs a scene.

A look at OpenStreetMap in the app's box on 7 Dec found 1,094 named restaurants, 312 of them with opening hours. On a Friday most of their evening openings start at 5 pm, and the count open with 30 minutes to go jumps from 174 at 4:30 to 246 at 5. There were 383 bits of public art, 158 of them named. Of those 96 are sculptures, 29 statues, 11 murals and 1 an installation, and the rest are a stone, some graffiti, a building, a gallery tagged as art and 17 with no type, mostly plaques and memorials. There were 16 named markets, 9 with hours, among them a Canning Vale food hall open every day and Stock Road Market tagged just "Sa,Su". There were 9 named zoos, wildlife parks and farms, and 2 aquariums, and neither aquarium has its hours mapped, AQWA included.

## Decision

Restaurants (`amenity=restaurant`) are food and drink, and for Now they only show from 5 pm (`DINNER_FROM` in `src/hours.ts`), even when they're open for lunch, so a noon screen still gets cafés. Tonight already starts at 6 and Weekend shows them as they are. A restaurant that shuts by 6 pm every day is a breakfast and lunch place, and the deploy drops it. They can be an after line too, from 5 pm for Now and always for Tonight and Weekend, which look from 7 pm. The photo search skips them like it skips cafés.

Markets (`amenity=marketplace`) go in the events group, since a market is on at set times like an event and What's on is where I'd look for one. One that's on every day is a food hall or a row of shops, and gets dropped. A day with no times, like "Sa,Su", now counts as open round the clock and gets dropped too, the same as 24/7 already was.

Public art (`tourism=artwork` with a name) is culture. It only ships if it's a sculpture, statue, mural or installation, which keeps out plaques and memorial stones. It needs no hours, it's free, it counts as outdoors in the rain, and it gets an after line like a park, since it's somewhere you'd walk to and then want a coffee. Art merges by name within 100 m, so a mural mapped as a point and as a wall joins up, while two statues of the same person a kilometre apart stay two.

Zoos (`tourism=zoo`) and aquariums (`tourism=aquarium`) are culture, need hours, and are never free. A zoo has no roof, so it goes under the others when it's wet, and the aquarium goes up with the museums and galleries for the air conditioning when it's hot. Nothing inside a zoo's outline ships, which already kept out Perth Zoo's enclosures tagged as lookouts, and now keeps out its exhibits tagged as zoos and the dozen sculptures inside, but not the zoo itself. Neither gets an after line, since you're there for hours and there's food inside. The zoo uses the giraffe, kangaroo and kid scene, and the aquarium the walk-through tank with the manta ray and the shark.

None of them need a new colour. Each outdoor kind has its own, and the rest take their group's, so restaurants use `--kind-food`, markets `--kind-event`, and art, zoos and aquariums `--kind-culture`. On `--card` those are 6.95, 6.28 and 7.54 to 1 by day and 9.16, 6.01 and 9.59 by night, and the lowest on a pressed card is 4.99.

On the swipe deck's mood chips (ADR-031) restaurants get one of their own, Dinner, after A drink, since none of the others fit and "where's dinner?" is the question at 6 pm. Public art, the zoo and the aquarium go under Culture and markets under What's on, the same as their groups. With kids keeps the zoo, the aquarium, markets and public art, which are all fine for kids as they are, and leaves restaurants out like the cafés and bars. That goes for the after line too, so with it on, a park or a statue only ever suggests ice cream. Events typed as markets count too, so the Twilight Food Market goes in With kids the same as Fremantle Markets does.

## Consequences

On the 7 Dec pull the app ships 1,719 places instead of 1,309, with 268 restaurants, 131 bits of public art, 7 markets and 4 zoos (Perth Zoo, Cohunu Koala Park, Landsdale Farm and Armadale Reptile Centre), and every old kind's count is the same as before. `places.json` goes from 57.3 KB to 72.7 KB gzipped before the photos. The raw pull on the data branch grows by about 74 KB, and Overpass's answer from 10.24 MB to 10.44 MB. The query took 59.3 seconds on overpass-api.de against 57.7 for the old one 17 minutes earlier, so the extra statements cost next to nothing. The deploy drops 33 lunch-only restaurants, plus 10 whose hours are all open ends like "Tu-Su 17:00+", which ADR-012 already leaves out, and that takes Balthazar, Bivouac and Sienas with them.

No aquarium ships, because AQWA has no hours in OpenStreetMap. Adding them there is the fix, and the scene, colour and heat rule are ready for it. Bon Scott's statue in Fremantle has no `artwork_type`, so it's left out with the plaques until someone tags it. About 140 new places go to the photo search, which has a 15 minute budget a run (ADR-029), so it takes a few weekly runs before they all have a go. The heat line still says "museums and galleries go first" when the aquarium's on top. Dinner on Now before 5 pm finds nothing, and the empty card offers the weekend or all kinds, but not Tonight, which is what you'd want.

I thought about restaurants at any time they're open, but at noon in the city they'd crowd out the cafés, and lunch wasn't the call. Starting at 6 to match Tonight would miss the hour from 5, when most of them open. A fifth group for markets or the zoo would break the four-slot round, and markets as culture would hide them from What's on. Taking all named art would add 21 more, mostly plaques and memorials, and shipping AQWA without hours would break the rule that a place with no hours might be shut (ADR-003).

On the evening of 7 Dec the outdoor cinemas and the councils took the events to 285, and 59 of them were films and 34 live music, all with the general event scene, which is a row of market stalls. So `sceneFor` gives an event the scene for its type when there's one. Codex drew two more in the same eight colours from the old scenes, an outdoor cinema and a band on a small stage, traced with `docs/brand/trace-scene.py`, and market and exhibition events borrow the market and gallery scenes. That's a third of the events with a picture of what they are. The other types stay on the general one, since a scene each for 14 types is a lot of drawing for comedy or a talk.
