# ADR-035: FRINGE WORLD's events, read from its sessions list and placed with its venue map

## Status

Accepted (7 Dec 2026)

## Context

FRINGE WORLD is Perth's big summer arts festival, 20 Jan to 14 Feb in 2027, and it's most of what's on in the city for those four weeks. PLAN.md had it down to look at once the program was out, and on 7 Dec it was: 550 shows and 4,114 sessions at 107 venues, plus two preview days of one kids' show on 16 and 17 Jan.

The festival's site (fringeworld.com.au, run by ARTRAGE, a not-for-profit) has no API, JSON, iCal or RSS feed, and its show pages have no schema.org `Event` data. The sitemap lists the 550 show pages. What it does have is a View Sessions list at `/whats-on/sessions`, every session soonest first under its day and time, 30 a page with "Showing 4114 sessions" at the top. Each card has the show's name, its genre and length (`Comedy – 50 min`), the venue as "Big Top at The Pleasure Garden" or just "Northbridge Piazza", a Sold out tag when it is, and a link to the session that goes to the show's page. The list takes the days to show as `?dates[]=2027-01-24&dates[]=2027-01-25`, which is the same address its own Load more link uses. Its venue map at `/whats-on/venues/map` has every venue as a map marker with its name and point. There are no prices on the list, only on each show's page.

robots.txt disallows `/admin`, `/my-fringe`, `/search`, the filter dialogs (`/whats-on/filter` and `/whats-on/sessions/filter`) and a few Fringefeed filters, and allows the sessions list and the venue map. The Terms & Conditions page and the T&Cs PDF it links to cover buying tickets, getting into venues and posting on Fringefeed, and don't say anything either way about reusing what's on the website. Nothing needs an account or a key.

The obvious alternative was leaning on Eventfinda, which is already a source. Its sitemaps had 68 Perth events in 2027 on 7 Dec, and only 13 of the 550 Fringe shows were among them, about 2.4%.

## Decision

`scripts/fringe-world.ts` is a fifth `EventSource`. Each run asks the sessions list for today and the next 7 days in one query, pages on 30 at a time until it has the count the page gives, then fetches the venue map once. It's one request at a time with a second's pause before each, at most 60 pages, a 20 second timeout per request and 3 minutes in all, with the same user agent as the other sources. Outside the festival the list says "Showing 0 sessions", so a run is that one request and nothing else.

It asks for 8 days rather than the 10 the other sources keep, because the screen only ever looks a week ahead, to next weekend from a Sunday evening. 2027's busiest 8 days have 1,461 sessions, which is 49 pages, while its busiest 11 have 2,041, which would be 69, closer to the 3 minute limit for days nobody's looking at yet.

Each session becomes an event at the map's venue, so "Be Merry Comedy Club at Be Merry" is at Be Merry. The venue's name is what the maps links search for, and a space inside it wouldn't find anything. The start is the list's day and time, the end is the start plus the length, and a session with no length it can read runs to midnight like a Visit Perth session with no end. The late shows the list files as 12:00am on the 23rd start at midnight at the end of the 22nd, which is right. The price is unknown, since only the show pages have prices. Every session links to its show's page, so a show is one card, and it's saved and shared as one. The credit is "Events from FRINGE WORLD", and the footer adds a FRINGE WORLD link whenever the file has one of its events.

It leaves out sold out sessions, the shared `NOT_AN_OUTING` names (one art workshop in 2027), venues outside the metro box (Busselton and Mandurah, 62 sessions) and any venue the map doesn't have, and the log names each. In 2027 all 141 venue lines matched exactly one map venue.

The type goes by the festival's genre. Comedy is comedy, Children's Events is kids, Dance & Physical Theatre is dance, and Theatre & Performance, Cabaret & Variety, Circus and Magic & Illusion are theatre, the same as Eventfinda's circus and cabaret. Music & Musicals is live music unless the name says it's a musical or cabaret, and Visual Arts & Film is an exhibition unless the name says it's a film. Community & Special Events and Street Performances go by the name alone, so most of those have no type.

`withoutDuplicates` never merges two FRINGE WORLD sessions. The site has its own id on every session and never lists one twice, while one venue can have two shows in different rooms at the same time, like The Office Comedy Show and 100% Dark Comedy Show at MC Hub, which share "comedy show". Run over all of 2027 the old rule merged 5 of those. Against the other sources it's the same rule as before, and Eventfinda's copy stays first choice.

I think reading it is fine for the same reasons as Visit Perth and Fremantle. It's a not-for-profit festival's own public listing of its own program, robots.txt allows both pages, the terms are silent on reuse, and the app keeps only facts (name, time, length, genre, venue) and sends everyone back to the festival's page to buy tickets. At the peak it's about 50 spaced out requests four times a day with no images or scripts, about what one person scrolling through a week of the list would cause.

## Consequences

Nothing shows until 9 Jan, when the preview days come into the 8 day window, and the real thing starts on 13 Jan. I checked it now in three ways. The tests use nine real cards and ten real map venues, trimmed. A one-off crawl of all 138 pages of the list on 7 Dec, run offline through the parser, read all 4,114 sessions, every time and length, and placed every venue, keeping 4,041 sessions from 538 shows, 3,880 of them with a type. And a real run against the live site with the clock set to 14 Feb took 7 requests in 8 seconds and kept 149 sessions from 127 shows.

At the peak FRINGE WORLD adds about 1,440 sessions to `events.json`, which goes from about 140 events and 5 KB gzipped to about 1,600 and 65 KB, close to the size of `places.json`. One card per show keeps the deck from filling up with sessions, and matching events to places is one quick pass per event. Without prices, Free only never shows a Fringe show, even a free one. A session that sells out between runs shows for a few hours more. It reads HTML that could change, and a redesign shows up as a missing count or an empty map, which fails the source with the usual `::warning::` and ships the rest. With 8 days there's no spare day if the deploys stop, so a whole day with no runs loses next Sunday from Next weekend.

The alternatives were all worse. Eventfinda has 13 of the 550 shows. The show pages have prices but would be 550 requests a run. The list without the date filter is 138 pages, and mid-festival it might still start from the first day. The All Shows list is one card per show with no times. A geocoder or a hand-kept venue table like Fremantle's would be more work than the map, which already has every venue's point. Asking for the same 10 days as the other sources is 20 more pages a run at the peak for days the screen doesn't show.
