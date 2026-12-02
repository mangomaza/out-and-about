# ADR-002: OpenStreetMap through a weekly build step, kept on a data branch

## Status

Accepted (2 Dec 2026)

## Context

The places come from OpenStreetMap through the Overpass API. Overpass is free but shared, and the Perth query takes about 50 seconds. The data changes slowly, so once a week is plenty. Main only changes through pull requests, and the deployed site needs the data built into it.

## Decision

`scripts/fetch-places.ts` runs in the deploy workflow every Monday at 2 am Perth time, and whenever it's started by hand. It writes `places.json` with one place per line and commits it to a `data` branch that only holds that file. The deploy fetches `places.json` from that branch and builds the app with it, so a push to main redeploys with the last data without touching Overpass. The script refuses to write anything if Overpass sends back a remark (which is how it reports a timeout with partial results) or fewer than 1,000 places, so a bad pull never replaces a good one.

## Consequences

Each week's data can be diffed against the last, deploys don't depend on Overpass being up, and main stays code only. The cost is a second branch to know about, and a new clone has to run `npm run fetch-places` once before `npm run dev` shows real data.

Fetching at every deploy was the simplest option, with no branch and no committed data. But every merge would hit Overpass, an Overpass outage would block a code deploy, and there'd be no history to look back on while tuning the park filter. Having the bot commit to main would break the pull-request-only rule and bury the code history in data commits.
