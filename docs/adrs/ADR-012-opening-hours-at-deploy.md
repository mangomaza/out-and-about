# ADR-012: Read opening hours at deploy time

## Status

Accepted (6 Dec 2026). Leaving out places with no hours is superseded by ADR-062, with the limits in ADR-063.

## Context

Slice 2 brings in places that open and shut: cafés, ice cream shops, bars and pubs, museums and galleries. A café that's shut at 7 pm is worse than no café at all, so the call on 6 Dec was that one only counts when OpenStreetMap says when it's open, and one whose hours can't be read gets dropped. That's a lot of them. In the metro box on 6 Dec, 262 of 972 named cafés had an `opening_hours` tag, along with 17 of 71 ice cream shops, 100 of 377 bars and pubs, 12 of 35 museums and 9 of 32 galleries.

The tag is a small language of its own. Most values are plain (`Mo-Fr 07:00-15:00; Sa,Su 08:00-14:00`), but Perth's also have `PH off`, `Su[1] 14:00-17:00` for the first Sunday of the month, months like `Dec-Feb`, evenings past midnight, open ends like `11:00+` and comments in quotes. The phone needs two answers from it, whether a place is open now with time left, and whether it's open at some point this weekend, both on Perth's clock whatever timezone the phone's in.

## Decision

The pull only fetches those kinds when they have a name and an `opening_hours` tag, and keeps the tag and any `fee` tag as they are on the data branch. The deploy reads each one with opening_hours.js, as a devDependency that never ships, and turns it into a weekly timetable: seven days, Monday first, each a list of `[open, close]` in minutes from that day's midnight. A night that runs past midnight stays on the day it started and closes after 1440, so 5 pm to 2 am is `[1020, 1560]`. `scripts/opening-hours.ts` asks the library for the seven days from the day the deploy runs, on Perth time (`npm run build-places` sets `TZ=Australia/Perth`), so a rule with dates in it comes out right for that week. That covers `Su[1]`, months and public holidays, since the library knows WA's. The deploy runs every Monday at 2 am, so the week it builds is the week the app uses.

An open end or a comment comes back from the library as "unknown" with a closing time it guessed, so that part gets left out and the rest stays. A tag the library can't read, or one with nothing left once the unknowns are out, means the place is dropped, and `build-places` logs both counts on every deploy. So is one whose week says it never shuts, since nothing the app lists is really open around the clock in Perth. A review of the picks on 6 Dec found 3 tagged `24/7`, two cafés and a gallery in Waterford, and the gallery was the culture pick from Fremantle and Subiaco at 9 pm because it was the only one "open". A museum or gallery tagged `fee=no` ships as `free: true`. Cafés, ice cream and bars never do.

On the phone, `src/hours.ts` turns now into minutes since Monday midnight in Perth (through `perthTime`, from the events work) and checks it against the timetable. Now means open with at least 30 minutes to go, long enough to get there and order. This weekend means an opening on the coming Saturday or Sunday, or what's left of the current ones, with the same 30 minutes left in it.

## Consequences

On the 6 Dec pull the library read all 400 tags, and 16 had nothing left: 14 bars and cafés with only open ends like `Mo-Su 11:00+`, a pub tagged `closed`, and a café that only said which days it's shut. So 384 ship, 259 cafés, 87 bars and pubs, 17 ice cream shops, 12 museums and 9 galleries, and 5 of the galleries and museums are free. The phone gets no parser, only numbers, and `places.json` goes from about 23 KB to 42 KB gzipped, of which the hours are about 4 KB and the rest is the new places and their suburbs (ADR-007).

The timetable is only right for the week after a deploy. That's fine while the Monday cron runs, but a public holiday or a first-Sunday rule further out than that gets missed, and if the deploys stopped for a few weeks the hours would carry on as that one week. Seasonal hours follow the week of the deploy, which is the one I'd want. The hours are only as good as whoever mapped them, too. Cantina in Subiaco says midnight in OpenStreetMap and 8 pm on Broadsheet, and the fix for that is editing OpenStreetMap. Dropping open ends costs 12 bars and 2 cafés, but guessing a closing time is exactly how a shut place ends up on screen.

opening_hours.js is LGPL-3.0 and about 4.6 MB with its dependencies, which is fine for a build step because none of its code reaches the site. It's the long-standing parser for the tag, it had a release on 16 Nov 2026, and it read every one of Perth's 401 values on the first try. simple-opening-hours was the small MIT option, but it hasn't had a release since 2022 and it took values it couldn't really read without complaining, which would let a wrong timetable through. Writing my own parser for the common forms would have covered about 97% of Perth's values, but then I'd own every odd case like `Su[1]` and `PH off`. Parsing on the phone was the other way round, and it would have meant shipping the whole library to answer two questions.
