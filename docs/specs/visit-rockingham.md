# Spec: Visit Rockingham events

## What it does

The City's Kentico search started answering 405 on 14 Dec 2026. Switch off just that reader and keep its code and tests, as we did for the Arts and Culture Trust. Rockingham gets its own source from the Visitor Centre's [What's On calendar](https://www.visitrockingham.com.au/events). The deploy reads the public Teamup iCal feed once. The footer thanks Visit Rockingham whenever one of its events gets in.

## Acceptance tests

- Unfold the lines and read escaped punctuation from a cut of the 14 Dec feed. A colon in a title and commas in an address survive. The cruise on 16 Dec starts at 6.30 pm Perth time whatever clock the runner uses.
- Keep sessions overlapping the deploy's ten days. Expand weekly repeats from their first day, including the Sunday markets that started in 2025. Respect the UTC end of a series and Perth dates off, including Christmas Eve. Skip and log repeats we can't read safely.
- Match the venue among the app's places in Rockingham's suburbs or look it up in a table checked against OpenStreetMap. Leave out an unknown venue and name it in the log.
- Run the council outing filter. Keep the twilight market, carols and Santa Kite Fest. Leave out Workshops & Classes even when the title doesn't say workshop, and catch classes and groups in other categories too.
- Give each session its own id and link to its event or, without a link, What's On. Keep the facts only. The source health report counts Visit Rockingham before the usual deduplication. A bad response shows up as a failure.
- Run it live with the app's places and check what merges with other sources. Record the window, requests, sessions and any missing venues in PLAN.md.

## Out of scope

No Google search, workarounds for the City's bot check, fetching event pages or geocoding at deploy. No general iCal library, changes to other councils' rules or changes to the Coffee card.

## Changes from the spec

The saved feed has date-only exhibitions too. Like a City of Perth permit, a run of days stays together, ending at midnight at the start of Teamup's end date. That keeps Tethered Narratives in the window. The heatwave pop-up goes out under the existing library rule.

The feed's eight weekly rules need their exact end times, UTC cutoffs and Perth dates off. The quiz reader guesses a duration and Fremantle reads schedules written in words, so I used the shared date and time helpers and stepped by seven days here. Teamup's feed has no price field. I only count explicit admission wording, like the yacht club's $5 visitor fee.

Two workshops were filed under Arts & Culture in the window. The name catches Christmas Wreath Workshop, but only the registration wording catches Motanka Dolls. The reader checks that wording without keeping the description. A festival that happens to offer a workshop still gets in.

For streets without house numbers in OpenStreetMap I checked the lot on Landgate's address map before picking the point on the street. I checked merges against the deployed file, which includes Eventfinda. The local deploy doesn't have its login.

The footer test now uses the twilight market. I checked the rendered link with and without the market. The size suite still needs a run outside the sandbox because macOS blocked the browsers at startup.
