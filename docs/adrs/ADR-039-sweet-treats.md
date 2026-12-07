# ADR-039: Sweet treats beyond ice cream

## Status

Accepted (7 Dec 2026)

## Context

The Sweet treat chip (ADR-031) only had ice cream shops behind it, since the pull counted `amenity=ice_cream` and `shop=ice_cream` as the `dessert` kind and nothing else. That came to 17 places in all of Perth, so from Scarborough on a Saturday afternoon the nearest one was 12 km away. Meanwhile bubble tea shops and dessert cafés are tagged `amenity=cafe` in OpenStreetMap, so they were showing up under Coffee as cafés. T4 Tea For U in Huntingdale is a bubble tea shop and its card said Café.

I counted what's in the pull's box on 7 Dec with a name and `opening_hours`. There were 12 cafés whose cuisine is bubble tea, 4 cake shops (`shop=pastry`), 4 takeaways (`amenity=fast_food`) with donut as their cuisine, 2 chocolate shops, 2 cafés with dessert, 1 each with ice cream or pancakes, and a few restaurants whose cuisine is dessert, frozen yoghurt or ice cream. There were also 51 bakeries with hours and 1 lolly shop (`shop=confectionery`).

## Decision

A place is a sweet treat when it's an ice cream shop like before, a cake shop (`shop=pastry`), a chocolate shop (`shop=chocolate`), or a café, restaurant or takeaway whose first `cuisine` value is a sweet one: dessert, ice_cream, gelato, frozen_yogurt, bubble_tea, donut, cake, crepe, waffle, pancake or churro. They all need a name and opening hours like the other places that open and shut (ADR-012). The query asks for the shops alongside `shop=ice_cream`, and for takeaways only when their first cuisine is on that list, since most takeaways are burgers and kebabs. Cafés and restaurants already come in whole, so `kindOf` sorts them.

Only the first cuisine counts. OpenStreetMap lists a place's cuisines with the main one first, so "waffle;dessert" is a dessert place, while "coffee_shop;cake" is a café that does cake and "moroccan;cake" is a Moroccan restaurant. Going by any value would have pulled every café with a cake in the window into Sweet treat and out of Coffee. Ice cream shops stay exactly as they were, even one that also lists bubble tea, and a café that isn't sweet stays a café.

Bakeries stay out. There are 51 with hours, but most are bread chains like Bakers Delight, and a loaf isn't an outing. Lolly shops stay out too, since there's only one with hours and it's a shop more than somewhere to go.

The label shouldn't say Ice cream on a bubble tea shop, so a sweet treat that isn't ice cream gets an optional `treat` on the place, a short lower case word for what it sells: bubble tea, cakes (cake shops and the cake cuisine), doughnuts, chocolate, pancakes, waffles, crêpes, churros, frozen yoghurt or dessert. Ice cream and gelato don't get one, since Ice cream is the kind's label already. `placeLabel` in `src/pick-details.ts` gives the treat with a capital, or the kind's label when there isn't one, and everything that showed the kind for a place uses it: the card's label, the Saved list, the map's card, the After line ("After: T4 Tea For U, bubble tea · 150 m") and what VoiceOver reads for each. The trim already keeps any field it doesn't drop, so `treat` goes through to the shipped `places.json` like `sea` or `walk`.

With kids keeps every sweet treat, not just ice cream. Bubble tea, doughnuts, cake and pancakes are as much a thing to take kids for as gelato, none of them sells alcohol, and splitting the kind by its treat would mean a second rule for something nobody asked for. So with With kids on, the After line can now suggest any sweet treat.

## Consequences

It only shows up after the next pull, because the raw `places.json` on the data branch has the kind but not the cuisine, so last week's cafés stay cafés until Monday. Going by my count on 7 Dec that's about 30 new places with hours, so Sweet treat should go from 17 places to something like 45, before the deploy drops any whose hours it can't read. The `dessert` count in the deploy log will say for sure.

The kind's scene is still an ice cream cone on the beach promenade, and its icon is still a cone. On a bubble tea or doughnut card the label now says what it is, but the picture doesn't. A scene for each treat would be ten more pairs of drawings for about 30 places, so it can wait until it looks wrong on the phone.

The takeaway rule uses the same list as the cafés, so a takeaway whose first cuisine is crêpes, waffles or churros counts too, not just donut, ice cream, frozen yoghurt, bubble tea and dessert. One list means one rule to explain.

Every word comes from how someone tagged the place, so a bubble tea shop tagged as `cuisine=coffee_shop;bubble_tea` stays under Coffee, and the fix is editing OpenStreetMap. I thought about a new kind for bubble tea, but it'd need its own colour, scene, icon and chip for a dozen places, and it's a sweet treat anyway. I also thought about keeping the label as Ice cream for all of them and only changing the chip, but that's the thing that was wrong in the first place.
