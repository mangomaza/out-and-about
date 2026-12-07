# ADR-033: Accessible toilets, shade, drinking water and showers on the facilities line

## Status

Accepted (7 Dec 2026)

## Context

ADR-024 put four facilities on park and beach cards, playgrounds, dog parks, toilets and barbecues, and left out drinking water, showers and shelters on the guess that they're at nearly every park. The counts say otherwise. In the app's box OpenStreetMap has 777 `amenity=drinking_water`, 129 `amenity=shower` and 1,597 `amenity=shelter`, 242 of them bus shelters and 16 carports. Toilets carry a `wheelchair` tag on 332 of about 900, 218 `yes`, 6 `designated`, 19 `limited` and 89 `no`. For a hot day or a swim, shade, a tap and a shower are things I'd pick a beach or park for, and accessible toilets are something some people need to know before they go.

I looked at dogs and trees too. Dog rules are tagged on about 80 parks, but only 24 that ship, split between `leashed`, `unleashed` and plain `yes`, which is too few and too mixed to say anything with. There are 33,351 `natural=tree` points, but they're street trees mapped wherever someone was keen, so the count says more about the mappers than the shade.

## Decision

The pull's facilities statement adds `shelter`, `drinking_water` and `shower` to the amenities it asks for, and `facilityOf` in `scripts/places.ts` has four new codes. Toilets tagged `wheelchair=yes` or `designated` are `accessible_toilets`, and `limited` stays plain toilets. A shelter is `shade`, except a bus shelter or a carport (`shelter_type=public_transport` or `parking`). Drinking water is `drinking_water` and a shower is `showers`. They get matched to parks and beaches exactly as ADR-024 does it.

The order is playground, dog park, toilets, accessible toilets, BBQ, shade, drinking water and showers, so what you'd pick a place for comes first. A place with accessible toilets ships with `toilets` as well, so a copy of the app from before this still says it has toilets, and the new app writes "accessible toilets" instead of both.

## Consequences

On the 7 Dec pull 448 of the 735 parks and beaches get a line, up from 414, and the 34 new ones mostly just have shade or water. 158 get shade, 134 drinking water, 37 accessible toilets and 25 showers, 20 of those on the 51 beaches. Cottesloe Beach reads "Toilets · shade · drinking water · showers" and Kings Park "Playground · accessible toilets · BBQ · shade · drinking water". The shipped `places.json` grows by about 5 KB before gzip for these, and the raw file on the data branch by about 180 KB, for the 2,238 extra facility lines.

The line gets long at the busy parks. 22 of the 448 run past the 54 or so characters that fit on a 390 px phone and lose their end to the ellipsis ADR-024 already has, and at 320 px it's 60 of them. Kings Park's loses the end of "drinking water". The order means it's the comforts that get cut, and VoiceOver still reads the lot. Letting the line wrap would show everything but make those cards a line taller, which is the squeeze ADR-024 was avoiding, so that's left as a question for the redesign.

A shelter isn't always shade you'd sit in, and a tap tagged years ago might be gone, but the same goes for every playground and toilet the line already trusts.
