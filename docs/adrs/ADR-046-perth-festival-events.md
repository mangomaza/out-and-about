# ADR-046: Perth Festival's events, read from its content API before the season starts

## Status

Accepted (7 Dec 2026)

## Context

Perth Festival runs 5 to 28 Feb in 2027, and its Lotterywest Films are on at UWA's Somerville Auditorium from late November to March. On 7 Dec its program had 88 events and 221 sessions. The website is Next.js over an Umbraco CMS, and Umbraco's Delivery API at cms.perthfestival.com.au is public, so one GET with the header `Start-Item: website` gets the whole season with sessions, venue points and ticket prices, about 300 KB once `fields` trims it.

The website's robots.txt is Umbraco's stock one and disallows `/umbraco/`, but it's on the www host, and the API's on the cms host, whose robots.txt is a 404. I read the rule as keeping crawlers out of the back office, not an API on another host, and that's my call. The Terms and Conditions are about "purchasing a ticket to, or attending, any Perth Festival event" and say nothing about reusing the website.

Visit Perth already listed the films, but at 6 pm when the doors open, with no price. I'd rather build this now against the real program than in a rush in February.

## Decision

`scripts/perth-festival.ts` is another `EventSource`, one request a run. Every session becomes a timed event at the venue's point, ending after its length or at midnight, linking to its page on the festival's site. It's free when tagged Free or every ticket is $0, and it only gets a "from" price when the page shows prices. The festival's categories give the type. Standby sessions are left out, since the FAQ says that means "we have sold all the tickets we initially had available", and so are hub pages (`hideFromWhatsOn`) and anything it can't place.

An event with no sessions, like a free gig or an exhibition, has its days and hours in the text its page shows, like "5 – 28 Feb, Thu – Sun 5pm – late". The source reads one set of hours from that and makes a session for each day it's open. The text's days have to match the API's, and a run of days with more after its hours than an opening night is left out, since a second set of hours would make some days wrong. These are timed, not day-only like a permit, since a day-only event shows from 5 am.

The dedupe changes in two ways. The festival's copy wins, then Eventfinda's over Visit Perth's, and two festival sessions never merge, like FRINGE WORLD's. Visit Perth pins Lotterywest Films 280 m from the festival's point, so the 200 m rule kept both copies. Now copies from two sources with the very same name, once venue words are gone, can be up to 500 m apart, about a campus. Names that are only alike, and copies from one source, still need 200 m.

## Consequences

The live run took one request and under a second. It kept 202 of 207 sessions to come, plus 406 open days from 22 free gigs, exhibitions and the like, so a window from 5 Feb has 114 festival events, 63 of them free. The live file stayed at 222 events, with Visit Perth's 10 film sessions swapped for the festival's at 8 pm and $25, where the old rule would have doubled them. Five hubs and six events it can't place or time stay out, and the log names them. The reader is strict, so a new way of writing hours drops an event rather than showing it at the wrong time.

The 500 m reach could merge two different things with the very same name from two sources, on at once a few hundred metres apart, but I couldn't find one.

I turned down a few alternatives. Keeping Visit Perth's copies means the wrong time and no price. Reading 88 event pages is 88 requests for what one API call gives. Raising the 200 m rule to 300 m for everything would let partly matching comedy shows merge across Northbridge during FRINGE WORLD. Day-only events for the free gigs and exhibitions would show them at hours they're shut.
