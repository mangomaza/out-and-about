# Out and About

A web app for your phone that answers "what can we do near here right now?" It works out where you are and picks a few good parks, lookouts, walks and beaches nearby in Perth, plus cafés, ice cream shops, bars, museums and galleries that are open, with a shuffle button if none of them grab you.

It also shows what's on, from the City of Perth's event permits, Eventfinda and Visit Perth, with Now/This weekend and Free only switches next to Walk/Drive. When you already know you want coffee, a Show menu narrows the picks to outdoors, food and drink, culture or events, and a heart on each card saves it to a list kept on the phone. It's all built, and what's left is a few checks only my iPhone can do (see [PLAN.md](PLAN.md)). The site is at https://mangomaza.github.io/out-and-about/.

## How it works

There's no server. Once a week a GitHub Action asks OpenStreetMap's Overpass API for every named park, nature reserve, lookout, beach and walk trail in the metro area from Two Rocks to Singleton, plus the unnamed beaches along the coast and every named café, ice cream shop, bar, pub, museum and gallery that has its opening hours mapped, turns the answer into one JSON file and commits it to the `data` branch. The same run looks up a photo on Wikimedia Commons for each place with a Wikidata link, and saves the openly licensed ones to the `data` branch too, with the credit each licence needs. The deploy trims the places down to what the app needs, adds the photos that pass and shrinks them to WebP, builds the React app with it all and puts it on GitHub Pages. The photos get served from the site itself, never from Wikimedia. The ranking runs on the phone, so your location never leaves it.

```
weekly Action   Overpass -> scripts/fetch-places.ts -> places.json on the data branch
                Wikidata + Commons -> scripts/fetch-photos.ts -> photos.json and photos/ on the data branch
deploy          places.json + photos.json -> scripts/build-places.ts -> vite build -> GitHub Pages
                City of Perth permits + Eventfinda + Visit Perth -> scripts/fetch-events.ts -> events.json in the site
                Open-Meteo -> scripts/fetch-weather.ts -> weather.json in the site
phone           places.json + events.json + your location -> ranking -> up to 4 picks
                weather.json -> the line under the title and Now's order
```

`scripts/places.ts` does the conversion and the trimming, and its tests sit next to it. `scripts/photos.ts` has the photo rules (only JPEGs at least 800 px wide, only CC0, public domain, CC BY and CC BY-SA, and an author to credit), `scripts/wikimedia.ts` does the lookups and downloads, and `scripts/skipped-photos.ts` lists the photos that pass the rules but don't show the place, like a sign or a plaque. On the 6 Dec data about 160 of the 1,313 shipped places get a photo, cropped at deploy to the strip the card shows, about 34 KB each (ADR-011). The data branch keeps each park's outline so the park filter can work out how big each one is, because most of Perth's 2,400 or so named parks are small suburban reserves. The trim drops the outlines and the walks Overpass places outside Perth, and reads each café's or bar's opening hours into a weekly timetable with opening_hours.js, so the phone never needs a parser (ADR-012). A place whose hours it can't read gets dropped, because a café that might be shut is worse than no café. On the 6 Dec pull that's 1,310 places in about 42 KB gzipped before the photos, instead of 500 KB. The reasons behind each of these choices are in [docs/adrs](docs/adrs).

Events come in through the deploy too, but they never get committed (ADR-014). Every deploy runs `scripts/fetch-events.ts`, which asks each event source for what's on and writes `events.json` straight into the site, and four extra runs a day rebuild it so it stays fresh. The first source is the City of Perth's event permits, which mix in private functions and work parties, so `scripts/city-of-perth.ts` keeps the public ones and works out which days each one's actually on. The second is Eventfinda (`scripts/eventfinda.ts`), which has times, links back to each listing and sometimes a real price, and logs in with two repo secrets. The third is Visit Perth (`scripts/visit-perth.ts`), the City of Perth's visitor site, which has no API, so it reads the schema.org event data on each event's page, about 50 pages a run, two at a time and spaced out (ADR-018). A permit loses the days a listing with times covers, and when Eventfinda and Visit Perth list the same session, Eventfinda's copy stays. The file keeps the next 10 days, and with Visit Perth in it's about 140 events and 5 KB gzipped. If a source is down the site goes out without its events and the run gets a warning. `src/event-filters.ts` has the rules the screen will use (on now or later today, this weekend, in range for Walk or Drive, and free only), and `src/event-details.ts` writes a line like "Free · 7:30 pm", all in Perth time whatever timezone the phone's in.

On the phone, it asks for your location as soon as it opens and shows a few places and events within 2 km for Walk or 15 km for Drive, for now or this weekend, free or not. It remembers Walk or Drive and Free only, and always starts on Now. The line under the title opens a suburb search, for when location's off or you want to see what's near somewhere else, and `src/spot.ts` does the matching. A picked suburb only lasts until the app's closed (ADR-016). `src/ranking.ts` builds the shuffle rounds. Each round goes round four groups, outdoors, food and drink, culture and events, so you get a mix, and each Shuffle shows places you haven't seen yet (ADR-013). For the hour and a half before sunset, beaches and lookouts go to the top with the sunset time on their card, and once it's dark walks drop out of Now, which `src/sun.ts` works out on the phone (ADR-017). The weather comes in through the deploy like the events, an hourly forecast from Open-Meteo for five spots across Perth in a small `weather.json`, so the phone never sends its location for it (ADR-019). The line under the title says what it's like where you are, "Northbridge · 6:30 pm · 22° clear", or each day's high or rain for This weekend, and for Now rain puts the cafés, bars, museums and galleries above the parks and beaches, while a 35° afternoon puts the beach first, then the air conditioned museums, and leaves the walking trails out. `src/weather.ts` has those rules, and without a forecast for the hour the app works the way it always did. `src/hours.ts` and `src/switches.ts` work out what's open now or at some point this weekend on Perth's clock, and what's free, for the places and the events. `src/pick-details.ts` and `src/event-details.ts` write each card's label, a line like "0.4 km · ~5 min walk · open till 10 pm" and its maps links. Tapping a pick opens Google Maps, with a smaller Apple Maps link next to it, and both search for the place by its name and suburb, or an event's venue (ADR-007). A park, walk, beach or lookout card can end with somewhere to go after it, the nearest café, ice cream shop or bar a short walk away that's still open, from `src/after.ts` (ADR-020). The Show select next to Walk/Drive keeps one group's picks with `src/show.ts`, or swaps the rounds for the saved list, and it always starts on All kinds. The heart on each card saves it in `localStorage` through `src/saved.ts`, as ids only, with an event's end time so it drops off once it's over, and `src/SavedPicks.tsx` lists them closest first with whether each one's open, like "shut now, opens 7 am" (ADR-021). When nothing matches, `src/widen.ts` works out which switch would find something and offers just those. `src/use-location.ts`, `src/use-places.ts` and `src/use-events.ts` handle what the screen waits on, and `src/App.tsx`, `src/Picks.tsx` and `src/PickCard.tsx` are the screen itself. It looks like a field guide, with the place's photo or a small drawn scene from `src/Scene.tsx` on each card, and [DESIGN.md](DESIGN.md) has the colours, type and components. It installs from Safari's share menu with "Add to Home Screen", and a service worker in `src/sw/` lets it open with no signal once it's been opened with some. The page and the places still go to the network first, so with signal you always get the latest deploy (ADR-010). A photo gets cached the first time the phone shows it, so the places you've already seen keep theirs offline. [docs/design.md](docs/design.md) has the full design.

## Running it

You need Node 26 (there's an `.nvmrc`).

```
npm ci
mkdir -p data
git fetch origin data && git archive FETCH_HEAD | tar -x -C data
npm run build-places   # trims it into public/places.json and puts the photos in public/photos as WebP
npm run dev
```

That takes the last weekly pull from the `data` branch, photos and all, the same way the deploy does. `npm run fetch-events` writes `public/events.json` from the live sources in about 35 seconds, most of it the pauses between Visit Perth's pages. It skips Eventfinda unless `EVENTFINDA_USERNAME` and `EVENTFINDA_PASSWORD` are set, and only the deploy has those. `npm run fetch-places` pulls a fresh one from Overpass instead, which takes about a minute, and you only need it when you're changing the query in `scripts/places.ts`. `npm run fetch-photos` does the same for the photos. It only downloads the ones `data/photos` doesn't already have, but the first time that's about 180 of them and takes a few minutes.

A laptop doesn't know where you are in Perth, so add `?at=lat,lon` to the address to stand in for your location. `http://localhost:5173/out-and-about/?at=-31.96,115.83` is Kings Park.

CI runs `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.

Please go easy on Overpass. It's a free shared service, so pull the data once and keep the file instead of running the script over and over. If the main server's down, the script asks a second public one, and if both are down it waits two minutes and asks each of them once more (ADR-009).

## Data and licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence. Photos come from [Wikimedia Commons](https://commons.wikimedia.org) under their own licences, credited on each card.

Events from City of Perth event permits, the [XB Events in the City App](https://catalogue.data.wa.gov.au/dataset/perth-xb-events-in-the-city-app) dataset on data.wa.gov.au, published by the City of Perth under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app filters them to public events and reformats the names, places and dates. Each event in `events.json` carries that credit for the screen to show.

Some events come from [Eventfinda](https://www.eventfinda.com.au/) through its developer API, under its [API terms](https://www.eventfinda.com.au/api/terms). Each one links back to its Eventfinda listing, and the footer has a "Powered by Eventfinda" link whenever any of its events are in.

Weather forecasts from [Open-Meteo](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The deploy fetches them for five fixed spots and keeps the temperature, the chance of rain and the weather code by the hour, and the footer says "Weather from Open-Meteo" whenever they're in.

More events come from [Visit Perth](https://www.visitperth.com/), the City of Perth's visitor site, read from the schema.org data on its event pages. The app only keeps each event's name, times, place and price, every one links back to its Visit Perth page, and the footer says "Events from Visit Perth" whenever any are in.

The scenes and the icon started as ChatGPT images, then got traced to the app's palette and cleaned up by hand. Place names are set in [Young Serif](https://github.com/noirblancrouge/YoungSerif) under the SIL Open Font Licence (see [src/fonts/OFL.txt](src/fonts/OFL.txt)).

The code is MIT licensed (see [LICENSE](LICENSE)).
