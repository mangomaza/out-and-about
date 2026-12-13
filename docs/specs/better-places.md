# Spec: more real places, from open data

## Why

On 12 Dec Asad said there were no cafés within walking distance of Morley in the app, though Google shows plenty. Boards 9 and 10 on the design canvas measured it for all 337 suburbs. The typical suburb gets 3 kinds of thing within a 2 km walk, and 202 suburbs have 3 kinds or fewer. Most of the gap is our own rules: OpenStreetMap has 975 cafés in Perth, and we keep 264 because the rest have no opening hours. Some is thin data, and Overture (Meta, Microsoft, Foursquare and others, CDLA Permissive 2.0) has a lot OpenStreetMap doesn't. A Google Maps check of 48 Overture-only places showed it's only reliable for food and outdoor places it's at least 90% sure of and that aren't Foursquare's alone (7 of 8 real and open, against 22 of 48 overall). All the Places (CC0) adds real hours to about 66 chain cafés OpenStreetMap already has. ADR-062 has the reasons. With all of this, Morley goes from 0 cafés in a walk to 15, and suburbs with no café in a walk go from 192 to 50.

This job is for today's 13 kinds only. The nine new kinds, the Play chip, the minutes control and icons on the pins wait for the redesign, so no new `Kind`, chip or scene here.

## What to build

1. **Keep the places our rules throw away** (`scripts/places.ts`).
   - Drop `[opening_hours]` from the Overpass lines for cafés, bars, pubs, restaurants, markets, sweet treats, museums, galleries, the aquarium and the zoo, and drop the `needsHours && !tags.opening_hours` return in `toPlace`. A place with hours still carries `openingHours` the same as now.
   - Lookouts no longer need a name. Ask for `node[tourism=viewpoint]`. An unnamed one inside a named park or nature reserve from the same pull is "Lookout in Kings Park", and otherwise "Lookout near <suburb>" from `nearestSuburb`. The trims that drop the WA Museum's balconies and building floors still apply.
   - Public art with a name counts even with no `artwork_type`, but never `plaque`, `memorial`, `stone` or `bust_plaque`, and never when it also has a `shop` or `amenity` tag (those were the shops and galleries tagged by mistake in ADR-034). The named types in `ART_TYPES` still count with no name, the way they do now.
2. **Keep places with no hours at deploy** (`scripts/opening-hours.ts`). `placesWithHours` drops anything with no hours today. Keep a place with no `openingHours` as it is, with no `hours`. A place whose hours parse but say never open still goes, and so do the lunch-only and every-day rules as they are.
3. **The usual window** (`src/`). A place in a kind that needs hours (`NEEDS_HOURS`) but has none counts as open in its kind's usual window. The windows come from the share of Perth's mapped places that are open at each hour (cafés were Asad's call on board 9, and the rest follow the same idea):

   | Kind               | Mon to Thu            | Fri                   | Sat                   | Sun                   |
   | ------------------ | --------------------- | --------------------- | --------------------- | --------------------- |
   | Café               | 8 am to 2 pm          | 8 am to 2 pm          | 9 am to 2 pm          | 9 am to 2 pm          |
   | Restaurant         | 12 to 2 pm, 5 to 8 pm | 12 to 2 pm, 5 to 9 pm | 12 to 2 pm, 5 to 9 pm | 12 to 2 pm, 5 to 8 pm |
   | Bar and pub        | 12 to 9 pm            | 12 to 11 pm           | 12 to 11 pm           | 12 to 9 pm            |
   | Sweet treat        | 12 to 9 pm            | 12 to 9 pm            | 12 to 9 pm            | 12 to 9 pm            |
   | Museum and gallery | 10 am to 4 pm         | 10 am to 4 pm         | 10 am to 4 pm         | 10 am to 4 pm         |
   | Zoo and aquarium   | 9 am to 4 pm          | 9 am to 4 pm          | 9 am to 4 pm          | 9 am to 4 pm          |
   | Market             | none                  | none                  | 8 am to 12 pm         | 8 am to 12 pm         |

   Put them in one `WeeklyHours` table, `USUAL_HOURS`, beside the other hours code. `isOn` in `src/switches.ts` uses `place.hours ?? USUAL_HOURS[place.kind]` for those kinds, and still returns true with no hours only for `FREE_ANY_TIME` kinds and events. The restaurant-only-after-5-pm rule for Now stays. Within each kind's turn in the rounds, places with real hours that are open come first, closest first, then the window-only ones, closest first. On the card, where `describeOpening` would say "open till 3 pm", a window-only place says "Hours not listed". That goes for Tonight and This weekend too. The after line (`src/after.ts`) only suggests places with real hours, since "come here after" needs to be sure it's open. Update the card's line in `DESIGN.md` to say so.

4. **Overture where it passed** (a new `scripts/overture.ts`, run from the pull job).
   - **Getting it.** The pull job never installs npm packages, so don't add a parquet library. Have the job download the DuckDB command-line tool from its GitHub release (one `curl` and `unzip`, pinned to a version) and run a SQL file that reads Overture's places for the Perth box straight from its public S3 bucket and writes `data/overture-perth.json` with id, name, category (taxonomy primary, or `categories.primary` if the release has no taxonomy), confidence, operating status, the source datasets, lon and lat. Overture puts out a release about once a month, so pin the release name in a constant (`2026-11-18.0` to start) and keep the extract on the places branch next to `places.json`, only downloading again when the constant changes. If the download or DuckDB fails, log it and use the last extract, or go on with none, the way photos can't stop the places.
   - **The rule.** Keep an Overture place only when all of these hold. Its kind, from the category, is café (`cafe`, `coffee_shop`), restaurant (`restaurant`), bar (`bar`, `pub`, `beer_garden`, `wine_bar`, `cocktail_bar`, `sports_bar`), sweet treat (`ice_cream_shop`, `dessert_shop`, `gelato_shop`, `chocolatier`, `frozen_yogurt_shop`, and bubble tea if the taxonomy has it, per ADR-039), park (`park`, `botanical_garden`) or beach (`beach`). Confidence is at least 0.9. Its operating status is open or missing. Its datasets, leaving out `Overture` itself, aren't just `Foursquare`. Its name isn't on the takeaway list or the word list below.
   - **Not twice.** Drop it when OpenStreetMap already has a place of the same kind with the same name (lowercase, letters and digits only, a leading "the" dropped) within 150 m, or 250 m for parks and beaches.
   - **Takeaway list.** A `TAKEAWAY_CHAINS` list of chains that are takeaway, not a sit-down restaurant, starting from the ones seen in Perth: Subway, Domino's, KFC, Red Rooster, Chicken Treat, Hungry Jack's, McDonald's, Soul Origin, Noodle Box, Wokinabox, Oporto, Roll'd, Taco Bell, Pizza Hut. Matched on the start of the normalised name.
   - **Word list.** Names with any of: accountant, pty ltd, clinic, school, swim school, toy library, campus, apartments, real estate. They're the noise the check found.
   - An Overture place gets `id: "overture/<id>"`, its kind, name, lat, lon and `suburb`, and no hours, so it uses the window.
5. **Chain hours from All the Places** (a new `scripts/all-the-places.ts`, run from the pull job). All the Places only shares one zip of every spider's output, 3.2 GB. A zip keeps its file list at the end, so read it with HTTP range requests: fetch `https://data.alltheplaces.xyz/runs/latest.json` for `output_url`, read the end of central directory (and the zip64 one, since the zip is over 4 GB), find the members below, fetch each one's local header and data by range, and inflate it with Node's `zlib.inflateRawSync`. No new dependency. The members are `output/<spider>.geojson` for `muffin_break_au`, `jamaica_blue_au`, `the_coffee_club_au`, `starbucks_au`, `zarraffas_coffee_au`, `gloria_jeans_au`, `chatime_au` (a sweet treat, ADR-039), `mad_mex_au`, `tgi_fridays_au`, `alh_hotels_au` and `australian_venue_company_au`. Keep points inside the Perth box. When a place of the same kind from OpenStreetMap or Overture is within 120 m and its normalised name contains the brand's, give it All the Places' `opening_hours` as its `openingHours` if it has none. Otherwise add it as its own place, `id: "atp/<spider>/<ref>"`. Skip `fast_food` and anything at a servo. If any of it fails, log it and carry on without it.
6. **Credit.** The attribution line in `places.json` becomes "© OpenStreetMap contributors, ODbL · Overture Maps Foundation, CDLA Permissive 2.0 · All the Places, CC0", and About's line about where places come from says the same in words.
7. **Coverage every week** (a new `scripts/coverage.ts`). For each kind, the number of suburbs (of `suburbs` in `places.json`) with none within 2 km and within 15 km, and the median number of kinds within 2 km. The deploy prints it as a table in the log and saves `coverage.json` on the places branch. `scripts/report-source-health.ts` (ADR-059) adds a Places section to the sources issue listing any kind whose suburbs-with-none count went up by more than 20 since the last saved one, so a bad pull shows as a drop.
8. **The check sample** (a new `scripts/check-sample.ts`, `npm run check-sample`). It compares a new `places.json` with the live one and draws a seeded random sample of the places that are new: 100 food (café, restaurant, bar, sweet treat), 100 outdoor (park, walk, beach, lookout, art) and 100 culture (museum, gallery, market, zoo, aquarium), or all of a group if it has fewer. It writes `checks/<date>.csv` with id, group, kind, name, source (osm, overture or atp), lat, lon and an empty verdict column, and `--tally <file>` prints the share marked `real_open` by group and by source. Add `checks/` to `.gitignore`, since the verdicts come from looking at Google Maps and don't go in the repo. Don't run the check, Claude does it in the browser after the build.

## Tests first

Write these before the code, see them fail, then make them pass.

- `scripts/places.test.ts`: a café with no `opening_hours` is kept; an unnamed viewpoint inside a named park becomes "Lookout in <park>"; one outside any park becomes "Lookout near <suburb>"; a named artwork with no type counts, a plaque doesn't, and an artwork with a `shop` tag doesn't.
- `scripts/opening-hours.test.ts`: a café with no `openingHours` comes through `placesWithHours` with no `hours`, and one that's never open still goes.
- `scripts/overture.test.ts`: keeps a 0.92 café from meta; drops 0.85; drops a Foursquare-only one; drops a museum and a walk; drops a closed one; drops one with the same name as an OpenStreetMap café 100 m away but keeps one 200 m away; keeps a park 200 m from a same-named OpenStreetMap park only when it's over 250 m; drops "Noodle Box Armadale" and "Luxa Accountants".
- `scripts/all-the-places.test.ts`: reads members out of a small zip made in the test (stored and deflated, with a zip64 end record), with `fetch` passed in so no network is used; gives an OpenStreetMap Jamaica Blue 80 m away the chain's hours; adds one with no match as its own place; ignores a servo and fast food.
- `src/switches.test.ts`: a café with no hours counts as open Tue 10 am and not Tue 3 pm, open Sat 9:30 am and not Sat 8:30 am; a restaurant with no hours is open Fri 8:30 pm and not Tue 8:30 pm; a market with no hours is on Saturday morning and not Tuesday; `describeOpening` says "Hours not listed" for a window-only café.
- `src/ranking.test.ts`: in the café turn, an open café with real hours 1.5 km away comes before a window-only one 200 m away, and two window-only ones go closest first.
- `scripts/coverage.test.ts`: counts suburbs with none within 2 km and 15 km on a tiny made-up set.
- Keep every existing test passing, and `npm run test:sizes` too. Nothing on screen moves except the card's hours line.

## Docs

- `docs/adrs/ADR-012-opening-hours-at-deploy.md`: Status becomes "Accepted (6 Dec 2026). Leaving out places with no hours is superseded by ADR-062." Don't rewrite the rest.
- `docs/adrs/ADR-034-more-kinds.md`: Status gets "Art needing a type is superseded by ADR-062." added.
- `docs/design.md`: the data flow gets Overture and All the Places in the pull job and the window in the app.
- `README.md`: where the places come from.
- ADR-062 is already written.

## Not in this job

New kinds, the Play chip, the minutes control, pin icons and the new scenes (the redesign), Wikidata history (it comes with the History kind), council lists, and running the check or the showcase. Claude does the check after this is built, and it has to show at least 85% real and open in each group before it merges. A group that misses gets a tighter rule and that group gets checked again.

## Changes from the spec

The list above and `src/place.ts` have 14 place kinds, even though the introduction says 13. Coverage counts all 14 and leaves out events. There are no new kinds.

**Named art only.** Asad's call on 12 Dec 2026 was to keep `[name]` on the artwork query. The old pull never shipped unnamed art, and made-up labels like "Sculpture near East Perth" repeated up to 15 times in one suburb. Named art counts with any type or no type, apart from plaques, memorials, stones, `bust_plaque` and anything tagged as a shop or amenity.

**Unnamed lookouts.** The spare beach check now runs only on beaches. It had dropped every unnamed lookout and artwork because a point measures 0 ha. Lookouts with a made-up label use the pin for directions. Two with the same label within 1 km merge into one, since Herdsman Lake had seven called "Lookout in Herdsman Lake Regional Park". Named lookouts keep the old rule.

**Matching across sources.** Of the 1,883 places Overture added, 249 matched OpenStreetMap places with different spellings. All 25 of the sampled matches were real doubles. "The Wild Fig Cafe" was 33 m from "The Wild Fig", "Balmoral Hotel" was 14 m from "The Balmoral" and "Canning River Cafe" was 7 m from "Canning River Café". About 15 pubs from ALH and Australian Venue Co doubled up too.

`isSameName` lowercases the names, strips accents, splits on anything except letters and digits, and joins the remaining words after dropping `the`, `and`, `cafe`, `coffee`, `bar`, `pub`, `hotel`, `tavern`, `inn`, `bistro`, `restaurant` and `kitchen`. Each side needs at least four characters and either can contain the other. Overture checks every OpenStreetMap place of the same kind within 150 m, or 250 m for parks and beaches.

**Chain hours.** `branchOf` now uses the spider's chain name for food and coffee, and the venue name for both pub groups. ALH's brand is "ALH Hotels", which doesn't appear in the pubs' names. The pubs use `isSameName` within 120 m. Food and coffee still need the place's normalised name to contain the chain's. Takeaway prefixes still use `normalisedName`.

About had no line for place sources, so the credit goes under "How picks are chosen". The after line already required real hours. It got a regression test.

A chain match with hours already listed keeps those hours and gets no second card. When OpenStreetMap has the same café twice, the merged card keeps the hours even if only the second copy had them. Overture points use the match distances above. Running them through the old 4 km merge as well would lose separate places, and the park area test would drop every Overture park for lack of an outline.

The places branch here is called `data`. DuckDB writes a candidate extract outside it so a failed refresh can't overwrite the last one. A separate job saves the deploy's coverage there, keeping write access out of the job that installs packages. The comparison stays in `coverage.json` until the next successful pull so the four daily events runs keep it on the issue.

Three tests expected missing hours or untyped art to get a place dropped. Those expectations changed to match ADR-062. The other exclusions in those tests still apply.

Overture and All the Places pins get rounded to five decimal places like OpenStreetMap's, which took places.json from 216 to 201 KB gzipped. The size test's fixtures now have a bar with no listed hours, saved with the other two, so the Shared list shows "Hours not listed" at every size.

## Handoff

The review pull on 12 Dec, with the fixes in, shipped 5,384 places, up from 1,732 live. Overture gave 1,591 of them and All the Places 60, and All the Places filled in hours for 92 more. Morley has 16 cafés within a walk, 50 suburbs have no café in a walk (192 before), and the median suburb has 6 kinds within 2 km (3 before). places.json is 201 KB gzipped, up from 84 KB. 3,133 of the 3,960 places in the kinds that need hours run on the usual window. Tests, lint, the build and the size test (204 screens) all pass. The Actions jobs first run on the next pull after merge.

Before merging, check the sample on Google Maps. The worktree's `public/places.json` is that build, and `checks/2026-12-12.csv` there has the draw: 100 food, 100 outdoor and all 58 new culture places. Fill in the verdict column and run `npm run check-sample -- --tally checks/2026-12-12.csv`. Each group needs at least 85% real and open.

**The check on 13 Dec failed in every group.** Claude looked up all 258 places on Google Maps. Food was 75 of 100, outdoor 57 of 100 and culture 45 of 58. By source, Overture was 70 of 111, OpenStreetMap 105 of 145 and All the Places 2 of 2. Asad picked a tighter rule for each group, and ADR-063 has them with the numbers behind them. The verdicts are in `checks/2026-12-12.csv` in this worktree, which git ignores (ADR-062).

**Next, build ADR-063 on this branch, pull again and check again.** The pull drops Overture and DuckDB, and goes back to named lookouts and typed art. An OpenStreetMap café, restaurant, bar or sweet treat with no hours stays only when it has a website, phone, social link or Wikidata id, or its last edit is within seven years of the pull. Museums, galleries, markets, the zoo and the aquarium with no hours get the same rule with four years. The edit dates need `out meta` in the Overpass query. `check-sample` should seed its draw with the run's date, the same as its file name, so the recheck draws new places. Run over the 12 Dec build, these rules leave 1,660 new food places, 15 new outdoor places and 47 new culture places. Food gets a fresh 100, and since the sample put it at 90%, a fresh draw could still land under the line. Outdoor gets all 15, and 11 of them haven't been looked up yet. Culture's 47 were all in the 13 Dec check, and they're the whole group rather than a sample, so their 42 of 47 (89%) carries over with no new lookups as long as the new pull gives the same 47.
