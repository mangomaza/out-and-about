# ADR-046: Perth Festival's events, read from its content API before the season starts

## Status

Accepted (7 Dec 2026)

## Context

Perth Festival is the city's big international arts festival, 5 to 28 Feb in 2027, and its Lotterywest Films season runs at UWA's Somerville Auditorium from late November to March. On 7 Dec its 2027 program had 88 events and 221 sessions, 207 of them still to come and 127 of those between 5 and 28 Feb.

The website is a Next.js front end over an Umbraco CMS at cms.perthfestival.com.au, and Umbraco's Delivery API there is public, the same kind of API Subiaco's events page reads (ADR-042). One GET to `/umbraco/delivery/api/v2/content?fetch=descendants:/program/season-2027/&filter=contentType:eventDetail` with the header `Start-Item: website` gets every event in the season. Each event has its categories (Music, Film, Free, Family and so on), a route like `/program/season-2027/rohtko/`, and its performances, each with a venue, the days with their session times, lengths and a status like Standby, the ticket prices and whether the page shows them. Expanding the venue gives its point. The `fields` parameter cuts the answer to what the source reads, about 300 KB for all 88 instead of about 2 MB.

robots.txt on www.perthfestival.com.au is Umbraco's stock one. It disallows `/umbraco/` along with `/aspnet_client/`, `/bin/`, `/config/`, `/data/`, `/macroScripts/`, `/umbraco_client/`, `/usercontrols/` and `/xslt/`. That file covers the www host, which Next.js serves. The API is on cms.perthfestival.com.au, where robots.txt is a 404, and under the robots.txt standard that means nothing's off limits. I read the www rule as the template's way of keeping crawlers out of the old back office, not a rule about an API on another host, but it's a call I made, so it's written down here. The Terms and Conditions open with "Please read these Terms and Conditions carefully before purchasing a ticket to, or attending, any Perth Festival event" and are all about tickets, refunds and competitions, with nothing on reusing the website. The privacy policy is about personal information, and the footer just says "© 2026 Perth Festival". Nothing needs a login or a key.

Visit Perth already lists the Lotterywest films. All 10 sessions in the 10 day window on 7 Dec were there, but at 6 pm, when the doors open, while the festival's own sessions say 8:00 PM, its page says "Doors 6pm Film 8pm", and it has the $25 price that Visit Perth's copy doesn't.

Only those films fall in the window now, and the main festival is two months off. I'd rather it was built and tested against the real program now than written in a rush in February.

## Decision

`scripts/perth-festival.ts` is another `EventSource`. Each run is one request for the whole season, 100 events a page with a second's pause before any second page, at most 5 pages, 20 seconds a request and a minute in all, with the app's user agent.

Every session with a time becomes an event. It starts at its day and time on Perth's clock, ends after its length in minutes, or at midnight with none like a FRINGE WORLD session. The venue's name and point come from the API, rounded to 5 decimals. The link is the event's page, `https://www.perthfestival.com.au` plus the route without its last slash, which is how the site's own links look, and only on the festival's own site. The credit is "Events from Perth Festival" and the footer links to the program whenever one's in.

It's free when the festival tags it Free or every ticket is $0, and otherwise paid. It gets a "from" price from the cheapest ticket only when the event's page shows the prices, so Aborn: Boola boorn, whose page hides its $49 ticket, just says Paid. The type comes from the festival's categories: Music is live music, Theatre and Opera are theatre, and Dance, Film and Exhibition are themselves. Family only hints it's for kids, since the free gigs have it too, and anything else goes by its name (ADR-026).

It leaves out a Standby session, because the FAQ says "Where a performance is listed as Standby, we have sold all the tickets we initially had available for that performance." It also leaves out the shared `NOT_AN_OUTING` names (the API doesn't tag talks or workshops, and none of 2027's names match), a venue with no point or outside the metro box, and any event whose days have no session times. The log names each.

The dedupe changes in two ways. The festival's copy now stays over anyone else's, then Eventfinda's over Visit Perth's, since it has the real start and a price, and two of the festival's own sessions never count as one, like FRINGE WORLD's. The other change is the distance. Visit Perth pins Lotterywest Films 280 m from the festival's point for Somerville Auditorium, so the 200 m rule kept both copies of every film. Now two copies from different sources that overlap and have the very same name once the venue's words are gone ("Guided by Horses at Lotterywest Films" and "Guided by Horses") can be up to 500 m apart, about a campus. Names that are only alike, and two copies from one source, still need to be within 200 m.

## Consequences

The live run on 7 Dec took 1 request and 0.6 seconds. It kept 202 of the 207 sessions to come, 10 of them in the window, and left out 5 Standby sessions (The Avalanches twice, DJ Shadow, Ursula Yovich and A Night with ThornBird). Against that day's live `events.json`, 222 events, the old rule would have made it 232 with every film twice. Now it's still 222, with Visit Perth's 10 film sessions swapped for the festival's at 8 pm and $25.

The gap is the events with days but no times, 33 of them, including all 25 tagged Free. The free gigs at East Perth Power Station only say "Gates 5pm" in the page's date text, the exhibitions run for weeks, and the hub pages like The Embassy and Sanctum Series only have the season's dates. So Free only won't show any of them. They could come in later as day-only events like the City of Perth's permits, which would be its own decision. Some session times are when the doors open rather than the show, like the gigs at The Embassy, but that's the festival's own time and a fine time to turn up.

The season's path is in the code, so it needs changing to season-2028 next summer, and if nobody does, the source finds nothing new rather than anything wrong. The wider radius could merge two different things with the very same name, on at the same time, 200 to 500 m apart, from two different sources. I couldn't find a pair like that in the live file, and it's much less likely than two names that are only alike, which is why those keep the 200 m.

The alternatives were worse. Leaving Visit Perth's copies means the wrong time and no price. Reading the 88 event pages would be 88 requests for what one API call gives. Making the 200 m rule 300 m for everything would have fixed this pair but let partly matching names merge across Northbridge during FRINGE WORLD, like two different comedy shows 250 m apart. A table of Visit Perth venue fixes would only fix the venues I'd already found.
