# ADR-014: Events get built in the deploy, with no backend

## Status

Accepted (6 Dec 2026)

## Context

PLAN.md had slice 2 bringing in a small backend, because event feeds need API keys and a key can't sit on the phone. When I looked at the sources on 6 Dec that turned out to be the wrong way round. The phone never has to call a source. Everything on in Perth over the next week or so fits in one small file, like the places, and the phone can filter it by distance and time the same way.

The sources also differ in what they let me keep. The City of Perth's event permits are open data under CC BY 4.0. Ticketmaster only allows caching "for reasonable periods" and wants content gone within 24 hours of a request, and Eventfinda's terms (from what I could see of them) only let its listings show in the app that registered for the key. A public `data` branch keeps every old copy forever, and with no force pushes nothing can ever come out of it.

Scheduling has limits whatever runs it. GitHub's cron only runs on the default branch, runs late at busy times (the top of the hour most of all) and sometimes drops a run, and a public repo's schedules switch off after 60 days with no activity. Vercel's free cron runs once a day, Netlify's free plan pauses a project that runs out of credits, and Deno Deploy shuts down in April 2027. Cloudflare Workers is the most generous, but it's a second platform with its own secrets and deploys.

## Decision

`scripts/fetch-events.ts` runs in every deploy, just before `vite build`, and writes `public/events.json` straight into the site. Nothing gets committed anywhere. `deploy.yml` gets a second cron at 6:17 am, 11:17 am, 4:17 pm and 8:17 pm Perth time that rebuilds the events and redeploys, and the weekly Overpass pull checks `github.event.schedule`, so it still only runs on its own Monday cron or a manual run.

Each feed is an `EventSource` with a name and a `fetchEvents` in `scripts/`. One that needs a key gets it from an Actions secret through `process.env`, so the key stays in GitHub and the phone only ever sees the result. When a source fails, its events are left out and the run gets a `::warning::`, so the deploy still goes out with the places. The file keeps the next 10 days and drops anything that's ended or has no position. Each event has a place's `id`, `name`, `lat` and `lon` plus `kind: 'event'`, so the screen can mix it in with the picks, and it carries its source's credit for the screen to show.

The first source is the City of Perth's event permits, the ArcGIS layer behind data.wa.gov.au's "XB Events in the City App". It's every permit that's current or coming up, private functions included, so a permit has to be marked Public, not postponed, not a work function, and not only a promotion or a flyer handout. That still left stalls, literature tables, outreach and BBQs for people sleeping rough, the council's consultation pop-ups and the permits for a season's banners or floating stage, so names with those words get dropped too. The permits only carry days, not times, so every event is all day, and a season's permit (a Friday market from October to April) only counts on the days its schedule text lists, or every Friday when it says "Fridays". A run of up to a week with nothing listed counts as every day, and a longer one with nothing listed gets dropped. Price is "not sure" for all of them, since a permit never says.

## Consequences

It's free on a public repo, there's no second platform, keys live in one place, and no third party's data builds up in git. On the first run (6 Dec) the file was 7 events from 6 permits in the next 10 days, 2.4 KB, or under 1 KB gzipped. Events can be up to about 10 hours old overnight and 5 hours during the day, which is fine for what's on today or this weekend, but not for anything like sold-out status. Each run is a full deploy with its own small chance of Pages saying "try again later", and when that happens the last deploy stays up a few more hours. The 60-day switch-off shouldn't bite while the weekly pull keeps committing, but I couldn't confirm that a bot's push counts as activity.

The City of Perth data is thin. It only covers the city's own area, has no times, prices, links or descriptions, and the season rule drops things that really are on every day, like SkyVista at Langley Park, Fringe World's hub in Russell Square and the Rugby World Cup village. I'd rather miss those than send someone to a market on the wrong night. The name rule could drop a real event with "stall" or "table" in its name, and borderline ones still get through, like a junior cricket club's Saturday games. With every event "not sure" on price, Free only shows none of them, since a guess that turns out wrong costs someone money.

A small backend was the plan, and it'd buy live per-location queries and fresher data. But it means a second account and pipeline, keys in two places, CORS, and something that can fall over at 2 am, and Ticketmaster's 5,000 calls a day would run out with live calls, so it'd end up caching on a schedule anyway. Committing `events.json` to the `data` branch like the places (ADR-002) would have kept third-party data in history for good. Falling back to the live site's `events.json` when a source fails was the other option, but the next run is at most 10 hours away, and an empty list can't show anything stale. This gets another look if a source ever needs a query per person, the file gets big enough to slow the first load, or something has to be fresh to the minute. Cloudflare Workers would be my pick then.
