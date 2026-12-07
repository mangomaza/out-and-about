# Spec: City of South Perth events

## Why

ADR-040 left South Perth out on 7 Dec because 19 of its 23 cards were library sessions and 12 were booked on Humanitix, which the app never fetches. PLAN.md's Later section says to look again before Australia Day. Looked again on 7 Dec evening: its list now has its own big events, the 2027 Australia Day Morning Ceremony & Great Aussie Breakfast at Sir James Mitchell Park (26 Jan, 8 to 11 am) and 2027 South Perth Sounds (20 Feb, 5 to 8.30 pm), plus the Stronger Together Community Expo (11 Dec), library drop-ins like LEGO Day and Crafternoon, and Christmas Crafts Corner. So it gets a small reader of its own, the same kind as `scripts/armadale.ts`, `scripts/belmont.ts` or `scripts/gosnells.ts` (pick whichever is closest and follow its shape, logging and tests).

## The site (from the saved pages)

- The list is `https://southperth.wa.gov.au/discover/whats-on/Events`, paged with `?page=2`, `?page=3` (that's what was fetched; the saved pages are `scripts/fixtures/south-perth/raw/events-page-1.html` to `-3.html`). robots.txt only disallows the filter and sort parameters (`TopicsSelected`, `SortOrder`, `Keyword`, `FromMonth`, `FromYear`, `ToMonth`, `ToYear`), so never add those. Read pages until one has no new cards, with a sensible cap (say 6).
- The first four cards repeat at the top of every page as featured ones, so dedupe by link.
- A card links either to the City's own event page, `/discover/whats-on/Events/events-detail/<yyyy>/<mm>/<dd>/default-calendar/<slug>`, or somewhere else: Humanitix (`events.humanitix.com`), Facebook, or a landing page like `/discover/whats-on/christmas-in-the-city`. Only `events-detail` pages count. Never fetch Humanitix or any other host (a test should check no request goes anywhere else). Log what was left out and why, the way the other readers do.
- The date in the link is the first day, so a card whose first day is after the window's last day doesn't need its page fetched. A run of days, like "19 - 23 December 2026", can still be on in the window, so it does need its page.
- Each event page has labelled fields: DATE ("11 December 2026", or "19 - 23 December 2026"), TIME ("12 - 2.30PM", "8 - 11AM", "10AM - 2PM", "10.30 - 11.30AM", "All day"), LOCATION (a venue name, then a street address), COST ("Free", "Free, drop-in", "Free to attend | $7 for breakfast"). The saved event pages are in `raw/` named by slug.
- Fetch pages one at a time with the same pause the other council readers use.

## Rules

- Times: "12 - 2.30PM" means 12 pm to 2.30 pm, the start borrowing the end's am/pm when it has none, unless that makes the start after the end (then the start is am). "All day" over a run of days is a session on each day in the window, the way the councils' other readers handle an all-day run (check how `councils.ts` or the closest reader does it and match it, including `allDay`).
- Price through the councils' `priceOf`. "Free to attend | $7 for breakfast" should come out free (it's free to go), so check that and say in "Changes from the spec" if `priceOf` disagrees and you adjusted.
- Type and whether it's an outing through the councils' shared `typeOf` and `isAnOuting`, so the library's storytime and the like are handled the same as every other council's. Don't widen those rules.
- Venues: the councils' venue table, `scripts/council-venues.ts`, keyed the same way the others are. Add:
  - Sir James Mitchell Park - Flagpole: `node/13479224158`, the flagpole, at -31.97448, 115.86135.
  - Sir James Mitchell Park with "Cnr of Mill Point Road and Coode Street": the corner of the two, at -31.97726, 115.86480 (from the ways of Coode Street and Mill Point Road). If the table's keying makes "Sir James Mitchell Park" on its own go to the app's park place instead (`way/36954975`), that's fine too, but the corner is nearer where the stage is.
  - South Perth Library: `node/7736977349`, at -31.98798, 115.86666.
  - Manning Library: `node/6448925696`, at -32.01545, 115.86747.
  - Victoria Park Leisurelife Centre: already in the table as Leisurelife Centre (-31.98407, 115.89948), so make sure the South Perth wording finds it.
- Source id `south-perth`, credit like the other councils ("Events from the City of South Perth"), added wherever the other council sources are listed (`fetch-events.ts`, `events.ts`'s ordering if there's one, and the footer credits in `src/App.tsx`).
- The Stronger Together Expo is shared with Victoria Park and Canning, so it may also come from Victoria Park's reader; the existing dedupe should merge them. Mention in the ADR if a test shows it doesn't.

## Fixtures

The saved pages in `scripts/fixtures/south-perth/raw/` total about 1 MB. Keep only what the tests need, cut down to the parts the reader reads, like other councils' fixtures, moved up into `scripts/fixtures/south-perth/`, then delete `raw/`. The pages have the library's general phone and email, which are the City's own, fine to keep but drop them if the cut doesn't need them.

## Tests first (Vitest)

In the style of the closest council reader's tests, written before the code and seen failing:

- Reads the cards across the pages, deduping the featured ones.
- Leaves out the Humanitix, Facebook and landing-page cards, says so, and never requests another host.
- From 7 Dec: keeps the Stronger Together Community Expo on 11 Dec, 12 to 2.30 pm, free, at the Leisurelife Centre.
- With `now` on 20 Jan 2027: keeps the Australia Day breakfast on 26 Jan from 8 to 11 am at the flagpole, free.
- Reads each TIME wording above correctly (a small table test).
- Doesn't fetch the page of a card whose first day is after the window.

## Docs

- New `docs/adrs/ADR-054-south-perth-events.md` (Status, Context, Decision, Consequences, about one page), saying why it's in now when ADR-040 left it out, with what a local run from the fixtures keeps.
- ADR-040: a one-line update pointing to ADR-054.
- `docs/design.md`: South Perth in the councils' part.
- `PLAN.md` Later: change the South Perth sentence to say it's in.
- `README.md` if it lists sources.
- Writing style: casual, no em dashes, none of leverage, robust, comprehensive, seamless, utilize.

## Done when

`npx tsc -b && npm run lint --silent && npx prettier --check . && npx vitest run` all pass and `raw/` is gone. Don't commit. Add "Changes from the spec" at the end of this file for anything you did differently and why, with the fixtures you kept.

## Changes from the spec

- The saved pages put the repeated links in a featured slideshow above the regular cards. The reader checks both and takes the regular card's venue and tags when it has both copies.
- `priceOf` sees a dollar amount and calls the Australia Day ceremony paid. South Perth passes it the free admission wording because the $7 is for breakfast.
- The other council readers drop all-day listings without times. South Perth uses the City of Perth permits' midnight-to-midnight convention, with one session per day as requested. The all-day test uses the Christmas Crafts Corner page with the card renamed to Christmas Market so it passes the shared outing rules.
- `events.ts` gives some sources priority during dedupe, with the existing council readers on equal footing. South Perth uses that same default. The Expo dedupe test uses a representative Victoria Park copy because the saved pages only include South Perth's listing.
- Kept `events-page-1.html`, `events-page-2.html`, `events-page-3.html`, `stronger-together-community-expo.html`, `2027-australia-day-morning-ceremony---great-aussie-breakfast.html`, `2027-south-perth-sounds.html` and `christmas-crafts-corner.html`. The list fixtures keep the titles, links, venues and tags. The detail fixtures keep the four fields the reader uses. The remaining time formats are covered by table tests.
- The checks ran offline with the existing dependencies. TypeScript used temporary build-info paths, and Vitest used the native config loader with caching disabled, since the default paths write through the `node_modules` symlink.
