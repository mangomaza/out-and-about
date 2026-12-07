# ADR-042: Canning's and Subiaco's events, each from its own site's JSON

## Status

Accepted (7 Dec 2026)

## Context

ADR-040's survey found two more councils with something the app can read, but not in the Kentico format Stirling, Wanneroo and Joondalup share. Canning's events page has its listing as JSON inside the page, and Subiaco's events page fills itself from Umbraco's public Delivery API. Both clear the same bar as ADR-040. Canning's robots.txt is only `User-agent: *` and a sitemap line, with nothing disallowed, and its disclaimer says "all material on the City's website ... is protected under the Copyright Act 1968 and remains the property of the City of Canning". Subiaco's robots.txt is `User-agent: *` and `Allow: /`, and its privacy and disclaimer page says "The material produced by the City of Subiaco on this website is protected by copyright under the Copyright Act 1968." Neither has terms of use. So the app keeps only facts, each event's name, day, times, venue and whether it's free, every one links back to its page, and the footer names the council.

## Decision

Each council is its own file, `scripts/canning.ts` and `scripts/subiaco.ts`, since the formats have nothing in common, but both reuse `scripts/councils.ts`: its outing line, `priceOf`, `venueFromPlaces`, and `councilRequests`, which has the same user agent, 20 second timeout per request and 3 minute deadline as the Kentico councils. Both pause a second before each request after the first, fetch at most 40 event pages a run, and turn each session's day and times into one session with `sessionOn`, which goes through Fremantle's `sessionsOf`.

Canning's `/events/` page with `PageSize=200` has a `SearchResult` script with every upcoming session (134 on 7 Dec), each with its name, day, start and end time, location and page, plus a `CategoryTags` script. The sessions don't say their categories, so the source searches each of the 14 the way the page's filter does, a POST to `/api/events/search`, and joins them up by listing id. That's 15 requests before any event page, but the outing line needs the categories. Then it fetches each outing's page once for its Cost.

Subiaco's source makes the events page's own query, every `eventSchedule` under the events page from today on, which is every session (69) with its title, day, times, location, categories and link. Each outing's event, fetched by path with its venue expanded, gives the venue's name and point and the cost. Some venues' points are rounded to two decimals, like Market Square Park's -31.94, 115.83, half a kilometre out, so a rounded point goes by the table instead.

The outing line takes the councils' own categories. Canning's City Events count like Signature Events, and its Adults, Children and Youth, CREEC, Electrify Everything, Seniors, Waste and Sustainability, and Workshops and Programs are programs, as are Subiaco's Business & Professional, Family & Education, Health & Wellness, Hobbies & Special Interest, School Activities and Seniors. Anything filed under Hillview, Canning's intercultural community centre, is out, since it's all classes and groups and its choirs and folk dance would otherwise pass on their names. An event at a library counts as filed under Library, since Subiaco's Nintendo Switch Session has no categories at all. Subiaco's Music category gives live music when the name doesn't say.

`scripts/council-venues.ts` gets a small table for each, with each council's suburbs for the parks fallback. OpenStreetMap doesn't have Canning's Civic Amphitheatre, so it's a stand-in at the Civic Gardens site next to the council's offices, whose address the page gives.

## Consequences

On 7 Dec Canning had 39 sessions in the next 10 days and kept 2, the Christmas Carols Concert on 12 Dec and Shelley Food Trucks Night on 15 Dec, in 17 requests and 20.5 seconds. Subiaco had 25 and kept the Subi Night Market on 12 Dec, in 2 requests and 1.5 seconds. Nothing in the live file was near them on the same day, so `withoutDuplicates` merged none. It's not many, but most of what both councils list is library sessions and classes, and the bigger ones, sunset@subi, New Year's Day at Shelley and Australia Day, come into the window later.

Canning's Saturday Wholesale Market and Sunday Community Markets have no location in the listing, and their pages only give it in the text, Perth Markets at 280 Bannister Road, so `CANNING_VENUES_BY_EVENT` places those two by name, at Market City and the Sunday market's own point. Friday Night Eats at Hossack Park is still left out, since the only Hossack in the app's places is Hossack Reserve in Parkwood and I can't be sure it's the same. The See Subi walks start at street corners, so they'll be logged as unknown venues when they're on. Either source changing its format shows up as no listing or every page failing, which fails that council with the usual `::warning::`.

A shared reader for the two would have been mostly `if` statements, and geocoding addresses is still a service to lean on four times a day, as in ADR-040. Kwinana, Armadale and South Perth each still need their own reader.
