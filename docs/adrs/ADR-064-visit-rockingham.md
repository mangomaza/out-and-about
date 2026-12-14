# ADR-064: Rockingham's events from the Visitor Centre's calendar

## Status

Accepted (14 Dec 2026)

## Context

The City of Rockingham put a bot check in front of its whole site, so I switched its reader off ([ADR-040](ADR-040-council-events.md)). That left six pub quizzes within 12 km. Google has no events API and scraping its search breaks its terms. The Rockingham Visitor Centre, run by the Rockingham Tourism Association, has its own [What's On](https://www.visitrockingham.com.au/events) calendar on Teamup. It lists the City's events too.

## Decision

Read the [public iCal feed](https://ics.teamup.com/feed/ks7csrj576w6hiq4kn/0.ics) once a deploy. On 14 Dec 2026 [Visit Rockingham's robots.txt](https://www.visitrockingham.com.au/robots.txt) had an empty `Disallow:`. [Teamup's](https://ics.teamup.com/robots.txt) shut `/ks`, `/kS`, `/Ks`, `/KS`, `/events/`, `/c/` and `/examples/`, leaving `/feed/` open.

[Visit Rockingham's terms](https://www.visitrockingham.com.au/terms-and-conditions/), checked the same day, say "Don't try to copy, misuse, or tamper with the site or its contents." They also say "All images, logos and content on this website belong to Visit Rockingham or are used with permission. You're welcome to share links and information, but please don't copy or use content for commercial purposes without checking with us first."

My reading is the same as for Armadale (ADR-043). The app's free with no ads, so it's non-commercial. An iCal feed is there for calendar apps to subscribe to. As with Kwinana and ADR-047, I keep only the name, day, times, place, price and type. Each session links to its event or, when there's no URL, What's On. The footer credits Visit Rockingham. If they object, it comes out in one PR.

## Consequences

One request on 14 Dec gave 10 sessions in the next ten days, including the Sunday market whose first date was in 2025. I only expand the weekly rules Teamup sent, with their dates off. Anything I can't read safely goes in the log.

The feed gives venue names and addresses. I match those to the app's places in Rockingham's suburbs and keep a small table of OpenStreetMap points for the rest. For a street without house numbers I checked the lot on [Landgate's address map](https://services.slip.wa.gov.au/public/rest/services/SLIP_Public_Services/Places_and_Addresses_WFS/MapServer/3) and used the street outside it. That saves asking a geocoder every deploy. A new venue I can't place waits in the log until I add it.
