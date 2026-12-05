# Design

This is how Out and About works under the hood. The why behind each choice is in [the ADRs](adrs), and what's being built when is in [PLAN.md](../PLAN.md).

## What it's for

It answers "what can we do near here tonight?" on my phone. You open it, it finds where you are, and it shows a few good places close by, a mix of parks, lookouts, walking trails and beaches, with a shuffle if none of them grab you. Tapping one opens it in Google Maps. Slice 1 is weekday evenings, so it's all free places and nothing has dates or prices.

The thing it must never turn into is another map you scroll around, which is what most apps for this already are. It shouldn't need an account, cost money per use, or send my location anywhere. Slice 1 is done when I've used it for a real outing, by 31 Jan 2027.

## How the data gets to the phone

There's no server (ADR-001). A weekly GitHub Action pulls every named park, nature reserve, lookout, beach and walk route in the metro area, Two Rocks to Singleton, from OpenStreetMap's Overpass API and commits it to the `data` branch as `places.json` (ADR-002). On each deploy, `scripts/build-places.ts` trims that file down to what the app needs (ADR-005). Then `vite build` runs and the site goes to GitHub Pages. On the 6 Dec pull the app gets 926 of about 2,820 places (681 parks, 160 walks, 51 beaches and 34 lookouts) in about 23 KB gzipped.

Which places count is ADR-003. Parks are `leisure=park`, and nature reserves (`leisure=nature_reserve`) come in as walks, since they're where people go for a bushwalk (Bold Park, say) and the 42 walk routes on their own leave Walk mode thin. Parks and reserves both keep their outlines in the pull, and both have to pass the size filter, so they need to be over 3 ha or have a Wikipedia or Wikidata link. It was 2 ha until 6 Dec, when about 1 in 4 parks on a first Walk screen were 2 to 3 ha reserves named after their street. Lookouts are `tourism=viewpoint` and beaches are `natural=beach`. Nothing inside a zoo counts. Perth Zoo tags 18 of its enclosures as viewpoints ("Tiger enclosure", "Red Panda") and has a nature reserve called "Perth Zoo Other", and a zoo costs money and shuts at night, so the pull fetches zoo outlines (`tourism=zoo`) and drops every place inside one. The trim also drops the reserves that are only land records, since DBCA's imports bring in names like "Unnamed WA51385 5(1)(h) Reserve", private conservation covenants, land held for other uses (the 5(1)(h) reserves, one of them a winery's farm), and marine parks, their zones and river management areas out in the water. A lookout named after a floor of a building ("Monkey - 1st level balcony", at the WA Museum) gets dropped as well, and so do parks named as school or club grounds, and ovals and sports grounds (Baldivis Cricket Oval, Wembley Sports Park), even linked ones. Places tagged `access=private` or `access=no` get dropped at pull time instead, like the zoo rule, because the raw file only keeps what the trim needs and not the tags. So a new rule of that sort only shows up after the next pull, either the weekly one or a manual run. It takes the land act purpose off the end of a name, so "Matilda Bay Reserve 5(1)(g) Reserve" ships as Matilda Bay Reserve, and stray commas or spaces at the end of any name ("Jorgensen Park,") come off too.

The box went from Joondalup and Rockingham to the whole metro area on 6 Dec, since the old west edge cut Quinns Rocks, Butler, Alkimos and Yanchep off the coast. That brought in islands, and nothing on an island out in the sea counts, like the zoo rule, because Penguin and Carnac Islands need a boat and Garden Island is a naval base. The pull fetches islands that touch the coastline and drops anything whose pin or any corner of its outline is on one, since a strip of sand round Penguin Island can have its pin out in the water. River islands like Heirisson aren't coastline, so they stay. Named beaches left long gaps, nothing between Mindarie and Mullaloo and nothing from Coogee's Dogs Beach down to Warnbro, so the pull also takes unnamed `natural=beach` within 50 m of the coastline. The Swan isn't mapped as coastline, so that keeps out the river sand at Applecross and Como. Each one gets named after the nearest suburb or town point at pull time ("Safety Bay Beach", or just the suburb when it already ends in Beach, like Kwinana Beach), since the suburb points aren't needed for anything else, and the raw file marks it `unnamed` and keeps its outline. The trim drops one that's within 1.5 km of a named beach, which would be a second copy of it, or under 1 ha. On the 6 Dec pull that adds nine beaches from Two Rocks to Safety Bay. Burns Beach, Iluka, Alkimos and Kwinana still have none, because OpenStreetMap has no beach mapped there at all. Both rules hang off the coastline part of the query, so a mistake there would quietly empty them while the pull still looked fine, and the fetch logs the sea islands it found and how many unnamed beaches came in, with a warning on the Actions run when either is zero.

The trim drops the walks Overpass places outside Perth, then runs the size filters, the unnamed beach rules and the land record and name rules. A pin goes at the middle of its outline's bounding box, which misses an L-shaped park or a thin foreshore strip altogether, so a pin that's outside its own outline moves to the nearest corner of its biggest piece. The biggest, because a regional park's middle can sit closest to a small offcut, and Jandakot Regional Park's pin had landed on a 42 ha piece 7 km from the 397 ha main one. That moved 86 of the 802 pins that have an outline and ship on the 6 Dec pull, like Matilda Bay Reserve's, which had been out in the river. After that it merges doubles, since OpenStreetMap often has the same place more than once (Sorrento Beach three times) and splits big parks into pieces (Whiteman Park in three, Munday Swamp in six). Two places count as one when they share a name and a kind, or one's a park and the other a nature reserve, and their middles are within 4 km or their outlines come within 50 m. That chains, so the pieces of a long park all join up even when its two ends are further apart. The park stays if there is one, whatever the sizes, then a real name over one made up from a suburb, and then the biggest piece. So Munday Swamp ships as its 470 ha main swamp and not the 6 ha piece that came first by id, and Warnbro Beach stays where someone mapped it instead of moving onto 22 ha of unnamed sand that also got called Warnbro Beach. My first go was 500 m between middles, but that left both ends of Bannister Creek. 2 km did for the 2 Dec pull, then the 5 Dec one left Munday Swamp in two clusters 2.6 km apart, so it's 4 km now, and the only same-name pair left within 6 km is two different Memorial Gardens 5.2 km apart. Last of all it strips the outlines and the `unnamed` marks.

```
weekly Action   Overpass -> scripts/fetch-places.ts -> places.json on the data branch
deploy          places.json -> scripts/build-places.ts -> public/places.json -> vite build -> Pages
                event sources -> scripts/fetch-events.ts -> public/events.json (never committed)
phone           places.json + your location -> pickPlaces -> up to 4 picks
```

The app fetches `places.json` when it opens instead of bundling it into the code. The file only exists in the deploy, since `public/places.json` is gitignored and CI's build has no data, so importing it would break CI. Keeping it separate also means a data change doesn't change the code bundle.

## The logic

Everything with a rule in it is a pure function with Vitest tests next to it.

`distanceKm` in `src/distance.ts` is straight-line distance with haversine. `src/ranking.ts` turns the places in range into shuffle rounds, and a round never shows something an earlier round already showed (ADR-008). It keeps what's within 2 km for Walk or 15 km for Drive and lines each kind up closest first. Each round takes the next one off every kind's line. If that's fewer than 3, it tops up from the fronts of those same lines, closest first, with at most 2 of a kind. The rounds stop once every line's empty, and Shuffle goes back to the first round after the last. So with only parks in range you get parks 1 and 2, then 3 and 4, then 5 and 6. Picking the closest overall would give five parks most nights, which is why it goes by kind.

`roundsOf(places, here, mode)` gives every round, and `pickPlaces(places, here, mode, round)` gives round n, wrapping past the end. The P2 specs all still hold under this rule. The new ones pin down that a round never repeats an earlier pick and that the rounds stop when the lines run out. Before this, the top-up took the closest place overall, so with only parks in range the first Shuffle showed the same two parks. That happened at 299 of 340 points across Perth that had picks, in a check on the 2 Dec pull.

The time on each pick is a rough guess from the straight-line distance (ADR-006). It's the distance times 1.3 for the way roads and paths wind, at 5 km/h walking or 40 km/h driving, rounded to the minute with a minimum of 1. Under 50 m it says "here" instead ("Park · here"), since that means you're standing in it. The distance rounds before it picks a format, so 9.97 km reads 10 km rather than 10.0 km. Real travel times need a routing API, and that either costs money or leans on someone's demo server.

## Events

Slice 2 adds what's on, as one more kind of card in the same mix as the places. This PR is the data and the rules, and the screen with its switches comes in the next one.

Events get built in the deploy and never committed (ADR-014). `scripts/fetch-events.ts` runs in every deploy, just before `vite build`, asks each source in `scripts/` for its events, and writes `public/events.json` into the site. `deploy.yml` has a second cron at 6:17 am, 11:17 am, 4:17 pm and 8:17 pm Perth time that rebuilds the events and redeploys, and the weekly Overpass pull only runs on its own cron or a manual run, by checking `github.event.schedule`. A source is an `EventSource` with a name and a `fetchEvents`, so Eventfinda can come in later as one more file, with its key in an Actions secret. When a source fails the site goes out without its events and the run gets a `::warning::`. Then `upcomingEvents` in `scripts/events.ts` drops anything that's ended, starts more than 10 days out or has no position, and puts the soonest first.

An event (`src/event.ts`) has an `id`, `name`, `lat` and `lon` like a place, plus `kind: 'event'`, so the screen can turn it into a pick next to the places. It also has `start` and `end` as ISO times with Perth's offset, `allDay` when the source only gives days, a `venue`, a `price` of `free`, `paid` or `unknown` with `priceFrom` only when a source gives a real number, an optional `url`, its `source` and the `credit` its licence asks for. A weekly market is one event per week, and days in a row are one event, so a two-day festival is one card.

The only source so far is the City of Perth's event permits, the ArcGIS layer behind data.wa.gov.au's "XB Events in the City App" (`EVT_LOC_EVENTSCURRENT_PV`), which is open with no key. On 6 Dec it had 117 permits, 86 of them marked Public. `isForThePublic` in `scripts/city-of-perth.ts` keeps a permit when `PUBLIC_PRIVATE` is Public, `EVT_STATUS` isn't postponed or cancelled, `EVT_STYLE` has no work function and isn't only a promotion or a flyer handout, and the name doesn't say it's a stall, a literature table, outreach, a BBQ for people sleeping rough, the council's consultation pop-ups or a permit for a season's banners or floating stage. The private ones are work parties, a hens party, school graduations, a kids' soccer club and the like.

The permit's dates are days only. Every start and finish comes back at 3:10 pm Perth time, so the time means nothing, and every event is all day. A season's permit runs from its first day to its last, a Friday market from October to April say, so `daysOn` reads the free text `SCHEDULE` for the days it's really on. Dates it lists count ("05/12/2026", "27/12", "Sunday 13 December 2026", "20 & 21 December 2026"), and a year that's missing is whichever one puts the date inside the permit. A range like "02/10/2026 - 30/04/2026" is a season and doesn't count as two days. With nothing listed, a run of up to a week is every day, and a longer one is every Friday when it says "Fridays", or gets dropped. That drops a few things that really are on every day, SkyVista and Fringe World's hub, but it never sends anyone to a market on the wrong night. The name comes without its year or season ("Twilight Food Market 26.27" ships as Twilight Food Market), and the venue is the site's name out of capitals, or the street when the site's just "Kiosk Event Site" or "Reserve". Price is `unknown` for all of them, because a permit doesn't say. On the 6 Dec run the next 10 days had 7 events from 6 permits: Brass on the Grass, Tennis Ball Social Cricket on two Mondays, the Twilight Food Market, the Northbridge Activation Programme, a junior cricket club's games and the Latin Market, all in the city.

The rules the screen needs are pure functions in `src/event-filters.ts`, and they all run on Perth's clock through `Intl` (`src/perth-time.ts`), so a phone set to London gets the same answer. `isOnNowOrLaterToday` is anything that overlaps now until midnight in Perth. `isOnThisWeekend` overlaps the coming Saturday and Sunday, or the current ones on a weekend, from now on, so Saturday's events drop off on Sunday. `isInRange` uses the same 2 km and 15 km as the places, and `isFree` only counts `free`, so "not sure" stays out of Free only. `describeEvent` in `src/event-details.ts` writes the line under the name. It's the price ("Free", "Paid" or "from $25", and nothing for not sure), then when: "on now", a time for later today ("7:30 pm"), or a day and time ("Sat 10 am"). An all-day event says "today" or just the day, and a week or more out it gets the date too ("Wed 16 Dec").

## The screen

It's one screen and there's no router. From top to bottom it has the name, a Walk/Drive switch, the picks and a Shuffle button, with the OpenStreetMap credit at the bottom, which the data licence requires.

```
┌─────────────────────────────┐
│ Out and About               │
│ [ Walk ]  Drive             │
│                             │
│ Kings Park                  │
│ Park · 1.4 km · ~22 min walk │
│                 Apple Maps  │
│ Point Walter                │
│ Beach · 1.9 km · ~30 min walk│
│                 Apple Maps  │
│ ...                         │
│        [ Shuffle ]          │
│ Map data © OpenStreetMap    │
└─────────────────────────────┘
```

Each pick shows its name, then its kind, the distance and the rough time. Kinds read as Park, Lookout, Beach and Walking trail, so a walking trail doesn't get mixed up with the Walk mode. Distances under 10 km get one decimal place (0.6 km, 4.2 km) and anything further is a whole number (12 km). Tapping the pick opens Google Maps at the place's position, which means the app if it's installed and Google's site if it isn't. A smaller Apple Maps link sits on each pick as the fallback, with the place's name as the pin's label. Google comes first because it's what I use for directions (ADR-007). A website can't tell which apps a phone has, so it's two links instead of an automatic fallback. From a home screen web app, iOS might open the Google link in its own browser sheet instead of the Google Maps app. If my phone does that, Apple Maps becomes the main tap and Google turns into the small link, since Apple's links always open the app. The pick and the Apple Maps link are separate links side by side, because a link can't sit inside another one. Both carry the place's position, never mine.

Shuffle moves to the next round. Switching between Walk and Drive goes back to round 0, and so does a new location. The mode is remembered on the phone in `localStorage` under `out-and-about:mode`, so the app opens on whichever I used last. It's Walk the very first time, or if the stored value isn't `walk` or `drive`.

## Location

The app asks for my location as soon as it opens, through the browser's geolocation (`getCurrentPosition`, accepting a fix up to a minute old, with a 15 second timeout). The whole point is a quick answer, so there's no button to tap first. iOS keeps home screen web apps in memory, so when the app comes back to the front and the last fix is more than 10 minutes old, it asks again. A shorter gap doesn't, so going off to Maps and coming back doesn't reshuffle the picks. If the new fix is within 100 m of the last one, the app keeps the old position, since GPS wanders a few metres between fixes and a new position would reset Shuffle. If asking again fails, say indoors, the picks it already has stay put instead of turning into an error.

My position stays in the page. Nothing records it or sends it anywhere.

## What it says when there are no picks

| Situation                                             | What it shows                                                                                                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Places loading or finding where you are               | Finding where you are...                                                                                                                                                    |
| Location turned off or denied                         | How to turn it on (Settings, then Privacy & Security, then Location Services, then Safari Websites, which is the switch a home screen app uses too), and a Try again button |
| No fix in time, or the browser has no location at all | Couldn't find where you are, and Try again                                                                                                                                  |
| `places.json` didn't load                             | Couldn't load the places, and Try again                                                                                                                                     |
| Nothing within 2 km on Walk                           | Nothing within 2 km, try Drive                                                                                                                                              |
| Nothing within 15 km on Drive                         | Nothing within 15 km, and that it only covers Perth for now                                                                                                                 |

Shuffle only shows when there's more than one round, so it's hidden when there are no picks and when everything in range already fits on one screen. It's fixed to the bottom of the screen, where a thumb sits. A round can have more or fewer picks than the last one, and a button under the list moved by a card's height when that happened, so a quick second tap landed on a Google Maps link instead.

It follows the phone into dark mode, since it mostly gets opened in the evening. The colours are CSS variables with a dark set under `prefers-color-scheme`, and every pair of text and background passes 4.5:1 in both.

## Installing it

It installs from Safari's Add to Home Screen. `public/manifest.webmanifest` gives the name, "Out & About" as the short name so it fits under the icon, `standalone` display, the site's colours and 192 and 512 px icons. `index.html` links the manifest and a 180 px `apple-touch-icon`. The icons are the favicon's green circle with the cream dot, on a solid square, since iOS turns transparent corners black.

It opens with no signal once it's been opened with some (ADR-010). `src/sw/sw.ts` is a service worker that builds to `sw.js` at the site root, and `src/main.tsx` only registers it in a production build, so `npm run dev` never has one. At install it caches every file the build made, which a small plugin in `vite.config.ts` lists at the top of `sw.js`. After that, the hashed JS and CSS under `assets/` come from the cache, since a new deploy's page asks for new names, and only go to the network if they're missing. Every other GET under the app's address goes to the network first, `events.json` included, as a plain GET with `cache: 'no-cache'` so it skips Pages' 10 minute max-age (a cheap 304 when nothing's changed), and a good answer gets copied into the cache. The cached copy only gets used when the network fails, answers with an error or takes more than 3 seconds, and a late answer still lands in the cache for next time. So with signal it's always the latest deploy, straight after it lands, which matters because I check every deploy on my phone, and offline the events are the last ones it saw. The cache's name comes from the file names, not what's in them, so the four events deploys a day don't make the phone reinstall the worker. A redirect gets passed back for the browser to follow, and a page's fetch keeps its redirects manual, since a browser won't take a page whose redirect the worker already followed. The maps links and anything else off the app's address go straight to the network, and a navigation ignores `?at=` when it looks in the cache. Each build gets its own cache, named from a hash of its file list, and a new worker takes over straight away and deletes the old one.

The home screen app keeps its own storage apart from Safari, so it needs opening once with signal after it's installed before it works offline. Offline, the picks still show as long as the phone can get a fix, but the maps apps need signal unless the area's been downloaded in them.

## Showing it somewhere else

Adding `?at=-31.95,115.86` to the address uses that position instead of asking the phone. It's there so I can check the screen from my laptop and demo it in an interview that isn't in Perth. A malformed value gets ignored, and the app falls back to asking for my real location.

## Testing

The rules get Vitest tests: the distance, the size filter, the zoo and island checks, naming the unnamed beaches, merging doubles, the ranking, the time and distance labels, the two maps links, reading the stored mode, reading `?at=`, and what happens to the position after each fix or failure, including a browser with no location at all. The events side tests which permits count as public, the days read out of a schedule, the 10 day window, a source failing, the Now, weekend, range and free filters, and the detail line, with the time rules run again on a fake London or Los Angeles clock. So do the service worker's choices, which requests it answers, which files come from the cache first and when the rest fall back to it, with a fake network and cache passed in. The mode's storage gets passed in, so the test doesn't need a browser. The React component has no tests of its own, since that would mean jsdom and Testing Library for one screen that's mostly glue. It gets checked by hand at phone size in the browser, and then on my phone. The service worker only runs in a build, so checking it by hand means `npm run build && npm run preview`, then stopping the server to see it open offline.

## How it gets built

It goes in as three PRs. The first is the ranking change with its specs and ADR-008. The second is the data rules (nature reserves, the zoo, doubles), with ADR-003 and ADR-005 updated, then one fresh Overpass pull to check the numbers, and a manual run of the deploy after merging so the `data` branch gets the new query. The third is the screen, the install bits, ADR-006, ADR-007, `docs/interview-notes.md` and the README. The Google Maps check happens on my phone once the third one's deployed.

## Left for later

Events and the Free only switch are slice 2. They were going to bring in a small backend for the feeds' API keys, but the deploy builds them instead (ADR-014), so the only thing left that would need one is a routing API. A suburb search for when location's denied stays out unless the message turns out not to be enough.
