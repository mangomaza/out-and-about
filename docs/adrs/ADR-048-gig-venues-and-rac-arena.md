# ADR-048: Gig venues and RAC Arena

## Status

Accepted (7 Dec 2026)

## Context

The big nights out in Perth mostly weren't in the app. RAC Arena, the Astor Theatre, Lyric's Underground and Metro City each sell through Ticketek, Oztix or Megatix, and Eventfinda only has some of their shows, sometimes at the wrong time. Joost Klein at the Astor on 8 Dec is 5 pm on Eventfinda and 8 pm on the Astor's own list. 5 pm Perth is 8 pm in Sydney, so Eventfinda's copy looks like it was entered on the east coast's clock.

All four have their own list with the day and the time. RAC Arena's what's on page fills its list with a POST to WordPress's `admin-ajax.php`, the page's own call with a nonce from the page, and each event's page has its filters (comedy, concert, sport, family), an Audience line and a timings table like Doors Open 7:00pm and Show Begins 8:00pm. The Astor's `/event/` list has every show's date, doors and event time in one page, and its event pages add nothing. Lyric's Underground is a Wix page whose events widget data comes in the page as JSON, and Metro City's `/events` page carries its React app's data in `window.__RQ_STATE__`, the same data its `/api/` gives.

RAC Arena's and the Astor's robots.txt allow everything. Lyric's only disallows `*?lightbox=`, and Metro City's only disallows `/api/*`. None of them has terms about reuse. The Astor's only terms are its conditions of entry, about bags and what you can bring, and the other three have no terms page at all. The venues on Oztix's and Moshtix's lists (Rosemount, Mojos, Freo.Social) plus Crown, HBF Park and Perth Zoo are in ADR-050.

## Decision

The four go in through one file, `scripts/gig-venues.ts`, with a source each that share a polite getter, one request at a time with a second between them as the app, the same as the councils. Each one keeps only an event's name, start, end, venue, type and whether it's paid or free, and links back to the venue's own page. The footer thanks each venue when any of its events are in.

RAC Arena takes three requests and then one per event page. The nonce is read from the page as JSON, and the list call sends exactly what the page sends, with no filter. A card that says sold out or cancelled, or one that runs over several days like the United Cup, is left out before its page gets fetched. The start is the first timings row that says begins, starts or tip-off with a clock time, then Doors Open when the start's still TBC, which is the WWE nights. The end is a row that says end, otherwise midnight. Its filters give the type, with comedy, concert and sport before family, and an Audience of 18+ marks the event as adults only.

The Astor's list is one request, with the event time's range as the start and end and a TBC end as midnight. Lyric's is one request too, and everything there is a gig unless its name says otherwise. Its end is hidden on the page (Wix fills in four hours), so it's midnight, it's free when the note says free entry and paid when there's a ticket link, and every event links to the list page because the venue turned off event pages. Metro City is one request for the page, never `/api/`. Every event there is adults only, since the page says all shows are 18+. Its genre is nearly always a kind of music, and a club night or an after party is filed the same as a gig, so an event's only live music when its name says live, tour, concert or gig. Comedy is comedy and Fight Night is sport.

Two smaller changes came with it. An event now has an optional `adultsOnly`, and With kids never keeps one, whatever its name says. A show's name like "World Tour" no longer makes it a tour, and "Boxing Day" no longer makes it sport. For the Joost Klein double, a venue's own copy now wins the dedupe over Perth Festival's and Eventfinda's, since the venue knows its own times.

## Consequences

The live run on 7 Dec kept 18 events. RAC Arena listed 45 and kept 6 nights from 8 requests in 9.2 seconds: Gabriel Iglesias, three WWE nights, the Wildcats' Ignite Cup game and A$AP Rocky. The Astor listed 20 and kept 4 from 1 request. Lyric's listed 18 and kept 7, 2 of them free, and Metro City listed 22 and kept 1, the Subtronics after party. Merged with that day's live file, the only copy that dropped was Eventfinda's 5 pm Joost Klein, so it's one card at 8 pm.

What's given up: the Astor's copy has no type, so at first Joost Klein lost Eventfinda's live music label. Later on 7 Dec the merge started filling in a type or price the copy that stays doesn't have from the one that goes, for every source, which fixed it. RAC Arena's pages have no prices, so everything there is paid with no from price, and WWE starts when the doors open until the arena sets a time. A lot of Metro's nights will show as Event, which is better than calling a DJ set a gig. All four read markup or embedded data that can change, so a count that drops to nothing in the log means a reader wants a look.

Alternatives: Ticketek, Oztix and Megatix have the same shows, but they're ticket sellers with their own terms, and the venues' lists are where the times come from anyway. Metro City's `/api/events` is simpler to read but robots.txt asks bots to stay off it. RAC Arena's list without the POST is empty, so there's no way around the page's own call.
