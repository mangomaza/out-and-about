# ADR-043: Armadale's events, from its Trumba feed

## Status

Accepted (7 Dec 2026)

## Context

ADR-040's survey found that the City of Armadale's events page is a Trumba calendar, and Trumba serves any public calendar as JSON too, at `trumba.com/calendars/cityofarmadale.json`. It stayed out at first because of the City's terms and conditions, which say "You may view, copy, print and use the information on this site for non-commercial purposes only. If information on this site is required by a user for commercial purposes please direct your enquiry to the City's Administration at the address below." Out and About is free and has no ads, so on 7 Dec I decided that counts as non-commercial and Armadale can go in.

The only line about bots is in the City's separate terms for online services, the page for paying and booking things on its sites. Under "Your obligations" you agree you won't "collect users' material using software such as address harvesting bots, robots or web spiders". That's about what people put on the site, which the same page describes as information "that has been submitted by a person using the site", not the City's own event listings, so I don't read it as ruling this out. Both robots.txt files allow everything. The City's is `User-Agent: *` and `Allow: /`, and Trumba's is `User-agent: *` with an empty `Disallow:`. Trumba's terms of use say a calendar that isn't set to private "could be accessed, indexed, archived, linked to and republished by others including without limitation search engines", and Armadale's is public.

## Decision

`scripts/armadale.ts` makes one request to the feed, through `councilRequests` for the user agent, the timeout and the deadline. On 7 Dec the feed had 200 sessions running to 17 March, each with its name, start and end, venue linked to its street address, cost, tags and the calendars it's on, so there are no event pages to fetch. Every time says +0900 and WADT, but WA has no daylight saving and the times are the ones the pages give, like the carols' gates opening at 5:30, so they're read as Perth's clock. The start and end go through Fremantle's `sessionsOf` like a calendar link's, so a short run gets a session each day.

The outing line is `isAnOuting` with the Event Type tags and the calendar names as categories, and an event at a library counts as the library's. Armadale's Humanitix calendar is the places you book, at the library's sessions and holiday crafts or in the carols' accessible viewing area, so it joins Canning's Hillview as programs whatever the name says, which also stops the viewing area turning up as a second carols. A session whose Audience is only young people is a program too, the way Joondalup's seniors' clubs are, since the MyDale Music sessions read as live music but are mentoring for young musicians. A cancelled session is out.

The feed has no points, so `ARMADALE_VENUES` in `scripts/council-venues.ts` has Memorial Park and the four libraries, and anything else tries the app's parks in Armadale's suburbs. The carols and Australia Day only give the suburb, "Armadale", and both are at Memorial Park on Jull Street, so that name goes there. Placing them by event name like Canning's markets wouldn't last, since the names carry the year. Each session links to its `permaLinkUrl`, the library site's copy of the calendar open at that session, and only when it's on an armadale.wa.gov.au site. The footer thanks the City of Armadale.

## Consequences

On 7 Dec the feed had 60 sessions in the next 10 days and kept 2, Movie Day at the Library in Kelmscott on 8 Dec and Carols by Candlelight and Christmas Parade on 12 Dec, in 1 request and 4 seconds. Nothing in the live file was near either on the day, so nothing merged. The other 58 were story and rhyme times, groups, crafts, workshops, seniors' exercise, youth programs and the viewing area bookings. Australia Day comes into the window in January.

If the City of Armadale objects, it comes out, which is one line in `scripts/fetch-events.ts` and its credit. Someone at the City could also read the bots line more widely than I have, and that would be the same call. One request four times a day is about as light as a source gets. If Trumba changes the feed's shape, it comes back as no list and the source fails with the usual `::warning::`.

Sending a venue that's only "Armadale" to Memorial Park holds for the City's big nights, but anything else listed that way lands there too, so the cards and the log's unknown venues want a look now and then.
