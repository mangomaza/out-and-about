# Out and About

A web app for your phone that answers "what can we do near here right now?" It works out where you are and deals you a deck of good parks, lookouts, walks, beaches and bits of public art nearby in Perth, plus the cafés, sweet treats like ice cream, bubble tea and doughnuts, bars, museums, galleries, markets, the zoo and the aquarium when they're open, and restaurants once it's dinner time, one card at a time. Swipe right to save, left to skip, or tap Let's go for directions.

Try it at https://mangomaza.github.io/out-and-about/ on your phone. Outside Perth it'll offer a few suburbs to look around instead, and there's a [72 second tour](docs/showcase/2026-12-after-redesign/out-and-about-dec-2026-redesign.mp4) of the whole thing.

<img src="docs/showcase/2026-12-after-redesign/25-beach.webp" width="250" alt="A card for Cottesloe Beach with a photo, what's there, the water temperature and when the sea breeze is due"> <img src="docs/showcase/2026-12-after-redesign/29-map-day.webp" width="250" alt="The Map tab around Fremantle with a pin for each pick, and the card for Fremantle Markets"> <img src="docs/showcase/2026-12-after-redesign/15-dark-cards.webp" width="250" alt="The night look, a pink and plum card for a Northbridge restaurant with a drawn scene, open till 10:30 pm">

It also shows what's on, from the City of Perth's event permits, Eventfinda, Visit Perth, the Cities of Fremantle, Stirling, Wanneroo, Joondalup, Kwinana, Rockingham, Canning, Subiaco, Armadale, Belmont, Bayswater, Gosnells and Vincent, the Town of Victoria Park, the outdoor cinemas (Telethon Community Cinemas, Luna Outdoor and Rooftop Movies), WA Museum Boola Bardip, Kings Park, RAC Arena, the Astor Theatre, Lyric's Underground, Metro City, WASO, the Art Gallery of WA, the State Library of WA, the Arts and Culture Trust's theatres and, over summer, FRINGE WORLD and Perth Festival, with Walk/Drive, Now/Tonight/This weekend and Free only in a sheet that one line under the title opens. Tonight is for planning the evening from the afternoon, so at 2 pm it skips the cafés that shut at 4 and shows the bars that open later, like "from 4 pm, till 2 am".

When you already know you want coffee, mood chips narrow the deck to Fresh air, Coffee, Sweet treat, A drink, Dinner, Culture or What's on, and With kids keeps the playgrounds, beaches, ice cream, museums, the zoo and aquarium, markets, public art and kids' events, but never an 18+ one. Saving puts a card on the Saved tab, a list kept on the phone, which sends the whole list as one link for "which of these?" in a group chat.

Park and beach cards say what's there, like "Playground · toilets · BBQ" or "Shade · drinking water · showers", so it's easy to pick one with kids or a dog or on a hot day. Walking trails say how long they are and whether they loop back, and beaches on the sea say how warm the water is and when the sea breeze is due. Every card has train and bus directions too. A Map tab shows the same picks as pins, so it's easy to see which ones are close to each other. It's all built, and what's left is a few checks only my iPhone can do (see [PLAN.md](PLAN.md)).

## How it works

There's no server (ADR-001). Once a week a GitHub Action pulls Perth's places from OpenStreetMap's Overpass API, finds photos for them on Wikimedia Commons and commits the lot to the `data` branch (ADR-002). Every deploy trims the places (ADR-005), fetches the events and the weather, builds the React app and puts it on GitHub Pages, and four extra deploys a day keep the events fresh (ADR-014). The ranking runs on the phone, so your location never leaves it.

```
weekly Action   Overpass -> scripts/fetch-places.ts -> places.json on the data branch
                Wikidata + Commons -> scripts/fetch-photos.ts -> photos.json, photo-lookups.json and photos/ on the data branch
deploy          places.json + the photos -> scripts/build-places.ts -> vite build -> GitHub Pages
                the event sources below -> scripts/fetch-events.ts -> events.json in the site
                Open-Meteo forecast + marine -> scripts/fetch-weather.ts -> weather.json in the site
phone           places.json + events.json + your location -> ranking -> a deck of picks
                weather.json -> the line under the title, Now's order and the sea at a beach
```

### Places and photos

The pull takes every named park, nature reserve, lookout, beach and walk trail from Two Rocks to Singleton, plus public art, the cafés, bars, restaurants and the rest that have their opening hours mapped, and every playground, toilet, barbecue and tap (ADR-003, ADR-034).

At deploy, `scripts/build-places.ts` trims that with the rules in `scripts/places.ts`. It drops parks under 3 ha with no Wikipedia or Wikidata link, since most of Perth's 2,400 or so named parks are small suburban reserves. It merges places that are mapped twice and gives each playground or toilet to the park or beach it's at (ADR-024). It also reads the opening hours into a weekly timetable, so the phone never needs a parser, and drops a place whose hours it can't read, because a café that might be shut is worse than no café (ADR-012). On the 7 Dec pull that's 1,719 places in 73 KB gzipped, before the photos.

Photos come from a place's Wikidata item or, for most places, a Commons search near it. Only openly licensed ones get in (`scripts/photos.ts`), the searched ones wait until I've checked them by eye (ADR-029), and the deploy shrinks them to WebP and serves them from the site rather than from Wikimedia (ADR-011).

### Events

Events come in at deploy and never get committed. `scripts/fetch-events.ts` asks each source below what's on and writes the next 10 days into `events.json`. Few of them have a real API, so most readers ask for whatever the source's own page asks for, spaced out to go easy on the site.

| Source                                                       | Read by (in `scripts/`)                                                        | ADR     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------- |
| City of Perth event permits                                  | `city-of-perth.ts`, from open data, keeping the public ones                    | ADR-014 |
| Eventfinda                                                   | `eventfinda.ts`, through its developer API                                     | ADR-014 |
| Visit Perth                                                  | `visit-perth.ts`, from the schema.org data on each event page                  | ADR-018 |
| City of Fremantle                                            | `fremantle.ts`, from its WordPress endpoint and event pages                    | ADR-025 |
| FRINGE WORLD                                                 | `fringe-world.ts`, from its View Sessions list and venue map                   | ADR-035 |
| Stirling, Wanneroo, Joondalup, Kwinana and Rockingham        | `councils.ts`, one source for five sites the same agency built                 | ADR-040 |
| Canning and Subiaco                                          | `canning.ts` and `subiaco.ts`, from the JSON behind each events page           | ADR-042 |
| Armadale                                                     | `armadale.ts`, one request for its Trumba calendar's JSON                      | ADR-043 |
| Vincent and Victoria Park                                    | `council-connect.ts`, from their CouncilConnect HTML                           | ADR-044 |
| Belmont, Bayswater and Gosnells                              | `belmont.ts`, `bayswater.ts` and `gosnells.ts`, from an API or calendar each   | ADR-040 |
| Perth Festival                                               | `perth-festival.ts`, one request to the content API behind its site            | ADR-046 |
| Telethon Community Cinemas, Luna Outdoor and Rooftop Movies  | `cinemas.ts`, a small reader for each                                          | ADR-045 |
| WA Museum Boola Bardip and Kings Park                        | `wa-museum.ts` and `kings-park.ts`, from their what's on lists and event pages | ADR-047 |
| RAC Arena, the Astor, Lyric's Underground and Metro City     | `gig-venues.ts`, from each venue's own list, plus RAC Arena's event pages      | ADR-048 |
| WASO, AGWA, the State Library and the Arts and Culture Trust | `waso.ts`, `art-gallery.ts`, `state-library.ts` and `arts-culture-trust.ts`    | ADR-049 |

Each reader gives its events one of 14 types, like live music or comedy (ADR-026). Copies of one session from two sources get merged, and a source that's down just leaves its events out, with a warning on the run. FRINGE WORLD's busiest week takes the file to about 1,600 events and 65 KB gzipped.

### On the phone

`src/ranking.ts` deals what's within 2 km for Walk or 15 km for Drive into rounds of four. Each round goes round outdoors, food and drink, culture and events so you get a mix, and no round repeats an earlier one (ADR-008, ADR-013). `src/deck.ts` turns the rounds into the deck, `src/use-swipe.ts` does the swipe with plain pointer events (ADR-031), and `src/switches.ts` works out what's open for Now, Tonight (ADR-023) or This weekend on Perth's clock.

The order shifts with the light and the weather. Before sunset the beaches and lookouts go on top, and after dark the walks drop out and outdoor spots go last (ADR-017, ADR-041). The deploy saves an hourly Open-Meteo forecast for five spots into `weather.json`, so the phone never sends its location for it, and rain or a 35° afternoon reorders the deck too (ADR-019). A line above the deck says why.

Cards can say what's at a park or beach, how long a trail is, how warm the sea is (ADR-028), what's on there (ADR-026) or where to go after (ADR-020), and Let's go opens Google Maps directions (ADR-007). Saved picks stay on the phone (ADR-021), and Share list sends them as one link measured from the nearest suburb rather than from you (ADR-022). A suburb picker covers location being off (ADR-016, ADR-038), and a service worker in `src/sw/` lets the app open with no signal (ADR-010). `src/App.tsx` and `src/Picks.tsx` are the screen, and [DESIGN.md](DESIGN.md) has the look.

### The map

The Map tab draws the same picks with MapLibre GL JS on OpenFreeMap's free vector tiles (ADR-032). MapLibre is about 450 KB, more than the rest of the app put together, so `src/MapTab.tsx` only loads it the first time the tab opens and the service worker leaves it out of the install. The tiles come from OpenFreeMap's servers, so it sees roughly the area you're looking at, and nothing goes to it until the tab opens.

[docs/design.md](docs/design.md) goes much deeper, down to a paragraph on each event source, and [docs/adrs](docs/adrs) has the reasons behind each choice.

## Running it

You need Node 26 (there's an `.nvmrc`).

```
npm ci
mkdir -p data
git fetch origin data && git archive FETCH_HEAD | tar -x -C data
npm run build-places   # trims it into public/places.json and puts the photos in public/photos as WebP
npm run dev
```

That takes the last weekly pull from the `data` branch, photos and all, the same way the deploy does. `npm run fetch-events` writes `public/events.json` from the live sources in about 35 seconds, most of it the pauses between Visit Perth's, Fremantle's and the councils' pages, which all run side by side, and during FRINGE WORLD its pages can take it to a minute or two. It skips Eventfinda unless `EVENTFINDA_USERNAME` and `EVENTFINDA_PASSWORD` are set, and only the deploy has those.

`npm run fetch-places` pulls a fresh one from Overpass instead, which takes about a minute, and you only need it when you're changing the query in `scripts/places.ts`. `npm run fetch-photos` does the same for the photos. It only downloads the ones `data/photos` doesn't already have, but the first time that's about 180 of them and takes a few minutes, and then the search runs for 15 minutes, so you'll rarely want it. `npm run map-styles` fetches OpenFreeMap's Positron again and rewrites the map's two styles in `src/map/`, which you only need when changing the colours in `scripts/restyle-map.ts`.

The search's photos wait for a look before they ship. After a weekly pull, get the data as above and run `npm run photo-sheet`. It makes contact sheets of the found photos that aren't checked or skipped in `data/photo-sheets`, with the place, its kind and the file name under each, and prints a line for each one. The right ones' lines go in `scripts/checked-photos.ts`, and the wrong ones' file names go in `scripts/skipped-photos.ts`, which also makes the next pull look for a different one.

A laptop doesn't know where you are in Perth, so add `?at=lat,lon` to the address to stand in for your location. `http://localhost:5173/out-and-about/?at=-31.96,115.83` is Kings Park.

CI runs `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.

Please go easy on Overpass. It's a free shared service, so pull the data once and keep the file instead of running the script over and over. If the main server's down, the script asks a second public one, and if both are down it waits two minutes and asks each of them once more (ADR-009).

## Data and licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence. Photos come from [Wikimedia Commons](https://commons.wikimedia.org) under their own licences, credited on each card.

Events from City of Perth event permits, the [XB Events in the City App](https://catalogue.data.wa.gov.au/dataset/perth-xb-events-in-the-city-app) dataset on data.wa.gov.au, published by the City of Perth under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app filters them to public events and reformats the names, places and dates. Each event in `events.json` carries that credit for the screen to show.

Some events come from [Eventfinda](https://www.eventfinda.com.au/) through its developer API, under its [API terms](https://www.eventfinda.com.au/api/terms). Each one links back to its Eventfinda listing, and the footer has a "Powered by Eventfinda" link whenever any of its events are in.

Weather forecasts from [Open-Meteo](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The deploy fetches them for five fixed spots and keeps the temperature, the chance of rain and the weather code by the hour, and the footer says "Weather from Open-Meteo" whenever they're in. It also fetches the wind and the sea surface temperature for four spots on the coast, and keeps the hour the sea breeze comes in and each day's average water temperature. The sea temperatures come through Open-Meteo's marine API from the E.U. Copernicus Marine Service, so the footer also says "Sea temperatures generated using E.U. Copernicus Marine Service Information", linking to the [model's DOI](https://doi.org/10.48670/moi-00016), whenever they're in.

More events come from [Visit Perth](https://www.visitperth.com/), the City of Perth's visitor site, read from the schema.org data on its event pages. The app only keeps each event's name, times, place, price and type, every one links back to its Visit Perth page, and the footer says "Events from Visit Perth" whenever any are in.

Events in Fremantle come from the [City of Fremantle](https://www.fremantle.wa.gov.au/arts-and-culture/whats-on/)'s what's-on listing and its event pages. Its disclaimer doesn't say anything about reuse and its robots.txt allows the pages, so the app keeps only each event's name, days, times, venue and whether it's free, every one links back to its page on the council's site, and the footer names the City of Fremantle whenever any are in (ADR-025).

Events in Stirling, Wanneroo and Joondalup come from the [City of Stirling](https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar)'s and the [City of Wanneroo](https://www.wanneroo.wa.gov.au/things-to-do/event-calendar)'s what's on search, the [City of Joondalup](https://www.joondalup.wa.gov.au/whats-on/events-calendar)'s events calendar, and their event pages. Stirling's and Joondalup's disclaimers don't say anything about reuse, Wanneroo's terms let anyone use and reproduce what's on its site as long as the copyright stays with the City, and all three robots.txt files allow the pages, so the app keeps only each event's name, days, times, venue and whether it's free, every one links back to its page on the council's site, and the footer names each council whenever any of its events are in (ADR-040).

Events in Canning and Subiaco come from the [City of Canning](https://www.canning.wa.gov.au/events/)'s events page and event pages and the [City of Subiaco](https://www.subiaco.wa.gov.au/see-do/good-to-know/events/)'s public content API, the one its events page reads. Neither site has terms of use, just a copyright notice, and both robots.txt files allow everything, so it's the same deal as the other councils. The app keeps only each event's name, day, times, venue and whether it's free, every one links back to its page on the council's site, and the footer names each council whenever any of its events are in (ADR-042).

Events in Armadale come from the [City of Armadale](https://my.armadale.wa.gov.au/events/)'s Trumba calendar, through the JSON feed Trumba serves for it. The City's terms say the site's information can be used "for non-commercial purposes only", and Out and About is free with no ads, so I count it as non-commercial. Its only line about bots is about collecting what users submit, both robots.txt files allow everything, and Trumba's terms say a public calendar can be "republished by others". The app keeps only each event's name, day, times, venue and whether it's free, every one links back to the City's calendar, and the footer names the City of Armadale whenever any are in. If the City objects, it comes out (ADR-043).

Events in Kwinana come from the [City of Kwinana](https://www.kwinana.wa.gov.au/city-life/things-to-do/what-s-on)'s what's on page and event pages, through the same code as Stirling's, Wanneroo's and Joondalup's. Its robots.txt allows everything. Its terms say the site's information can be used "for non-commercial purposes only", and that no part may be "published without prior written consent of the City". I read that as covering the site's content, like its write-ups and pictures, rather than bare facts, so the app keeps only each event's name, day, times, venue and whether it's free, every one links back to its page on the City's site, and the footer names the City of Kwinana whenever any are in. Out and About is free with no ads, so it's non-commercial too. If the City objects, it comes out (ADR-040).

Events in Rockingham, Belmont and Bayswater come from the [City of Rockingham](https://rockingham.wa.gov.au/events,-culture-and-tourism/events/what-s-on-calendar)'s what's on search and event pages, the [City of Belmont](https://www.belmont.wa.gov.au/discover/what-s-happening/events-in-the-city/events-calendar)'s events API, the one its events page reads, and the [City of Bayswater](https://www.bayswater.wa.gov.au/arts-and-leisure/what-s-on-calendar)'s what's on search and event pages. All three robots.txt files allow them. Their terms are stricter than the others'. Rockingham's say content "must not be reproduced, reused, or redistributed without prior written permission from the City", Belmont's that its information can't be "modified or used for commercial purposes or republished unless prior written arrangements have been made with the City", and Bayswater's that you "may not reproduce or communicate any of the content on this website" without permission. I read those, like Kwinana's, as covering the sites' content, their write-ups, pictures and design, rather than bare facts about what's on. So the app keeps only each event's name, day, times, venue, price and type, with no descriptions, pictures or contacts, every one links back to its page on the council's site, and the footer names each council whenever any of its events are in. If a council objects, it comes out (ADR-040).

Events in Vincent and Victoria Park come from the [City of Vincent](https://www.vincent.wa.gov.au/events/)'s and the [Town of Victoria Park](https://www.victoriapark.wa.gov.au/events/)'s events pages and event pages. Neither site has terms of use, just a copyright notice, and both robots.txt files only keep bots out of their admin and script paths, so it's the same deal as Canning and Subiaco. The app keeps only each event's name, day, times, venue and whether it's free, every one links back to its page on the council's site, and the footer names the City of Vincent and the Town of Victoria Park whenever any of theirs are in (ADR-044).

Events in Gosnells come from the [City of Gosnells](https://www.gosnells.wa.gov.au/Leisure-and-Community/Whats-On/Event-calendar)' event calendar and event pages. Its robots.txt allows them, and the site has no terms of use, just a disclaimer about accuracy and a copyright line, so it's the same deal as Canning and Subiaco. The app keeps only each event's name, day, times, venue, price and type, every one links back to its page on the City's site, and the footer names the City of Gosnells whenever any are in. South Perth is left out for now, since nearly all of its list is the libraries' sessions, many booked on Humanitix (ADR-040).

During the festival, events come from [FRINGE WORLD](https://fringeworld.com.au/)'s View Sessions list and venue map. Its terms cover tickets, venues and Fringefeed and don't say anything about reusing the program, and its robots.txt allows both pages, so the app keeps only each session's name, time, length, genre and venue, every one links back to its show's page on the festival's site, and the footer names FRINGE WORLD whenever any are in (ADR-035).

Perth Festival's events come from the public content API behind [its website](https://www.perthfestival.com.au/program). Its terms are about buying tickets and going to its events and don't say anything about reusing the program, and the API's host has no robots.txt. The website's own robots.txt only shuts out Umbraco's usual back office folders on the website's host. The app keeps only each session's name, time, length, venue, price and type, every one links back to its event's page on the festival's site, and the footer names Perth Festival whenever any are in (ADR-046).

Outdoor films come from [Telethon Community Cinemas](https://communitycinemas.com.au/)' venue pages, [Luna Outdoor](https://www.lunapalace.com.au/cinemas/outdoor)'s page and [Rooftop Movies](https://rooftopmovies.com.au/whats-on)' what's on list and film pages. All three robots.txt files allow those pages (Luna's is a 404). Community Cinemas and Rooftop Movies only have terms for tickets and going along, plus a copyright line in the footer, and Luna has no terms page at all, so the app keeps only each night's film, start, length, venue and Rooftop's cheapest ticket for one person, every one links back to its session or film page, and the footer names each cinema whenever any of its nights are in. Moonlight Cinema is left out, since Cloudflare turns the deploy away and the app doesn't get around that (ADR-045).

Events at the museum come from the [Western Australian Museum](https://visit.museum.wa.gov.au/boolabardip/whats-on)'s what's on list and event pages for Boola Bardip, and events in Kings Park from the [Botanic Gardens and Parks Authority](https://www.bgpa.wa.gov.au/events)'s events list and event pages. Both robots.txt files allow them (Kings Park's is a 404). Their copyright notices are stricter than the councils'. The museum asks anyone using its content "other than for private purposes" to ask for written permission, and the authority allows "research, study and private non-commercial use" as long as it's named as the copyright owner and nothing's altered. I read those the same way as Kwinana's, as covering the sites' content and not bare facts about what's on. So the app keeps only each event's name, day, times, venue, price and type, with no descriptions or pictures, every one links back to its page, Kings Park's events name the authority as the owner, and the footer names the Western Australian Museum and the Botanic Gardens and Parks Authority whenever any of their events are in. If either one objects, it comes out in one PR (ADR-047).

Gigs and big nights come from the venues' own lists, [RAC Arena](https://www.racarena.com.au/whats-on/)'s what's on list and event pages, the [Astor Theatre](https://astortheatreperth.com/event/)'s event list, [Lyric's Underground](https://www.lyriclane.com.au/lyrics-underground)'s page and [Metro City](https://metroconcertclub.com/events)'s events page. Their robots.txt files allow those pages, and Metro City's only asks bots to stay off its `/api/`, which the app never calls. None of the four has terms about reuse, just the Astor's conditions of entry. The app keeps only each night's name, time, venue, type and whether it's free, every one links back to the venue's page (Lyric's turned its event pages off, so its links go to the list), and the footer names each venue whenever any of its nights are in (ADR-048).

Concerts, galleries and theatre come from [WASO](https://www.waso.com.au/whats-on)'s what's on page, the [Art Gallery of Western Australia](https://artgallery.wa.gov.au/whats-on/)'s Today view, the [State Library of Western Australia](https://slwa.wa.gov.au/whats-on/events)'s events page and the [Arts and Culture Trust](https://www.artsculturetrust.wa.gov.au/all-events)'s all-events list, show pages and box office pages for its shows. Each robots.txt allows those pages. The State Library's asks for 30 seconds between requests, so the app sends it one, and the box office's shuts its cart, checkout and admin paths, which the app never touches. WASO's and the Trust's terms are about buying tickets. The Trust's say "The use of automated means to Transact is strictly prohibited", where Transact means buying or getting a ticket, and reading the public list of a show's sessions isn't that (the owner said yes to it, one request a show a deploy). AGWA's copyright page is about the artworks. The State Library allows non-commercial use "provided you attribute the source of the information", so its events name it. The app keeps only each session's name, time, venue, price and type, every one links back to its page on the source's own site, and the footer names the West Australian Symphony Orchestra, the Art Gallery of Western Australia, the State Library of Western Australia and the Arts and Culture Trust whenever any of their events are in. If any of them objects, it comes out in one PR (ADR-049).

The first ten scenes started as ChatGPT images, then got traced to the app's palette and cleaned up by hand, and later recoloured for the Sky pool and Pink Lake look. The five for restaurants, markets, public art, the zoo and the aquarium were made by Codex's image tool with the old scenes as references, then traced to the same eight colours with [docs/brand/trace-scene.py](docs/brand/trace-scene.py). The icons are [Phosphor](https://phosphoricons.com/) under the MIT licence (see [src/icons/PHOSPHOR-LICENSE.txt](src/icons/PHOSPHOR-LICENSE.txt)). Everything is set in [Gabarito](https://github.com/naipefoundry/gabarito) under the SIL Open Font Licence (see [src/fonts/OFL.txt](src/fonts/OFL.txt)).

The map is drawn with [MapLibre GL JS](https://maplibre.org/) (BSD-3-Clause), the one big dependency, since nothing smaller draws vector tiles that can be recoloured for night. Its tiles and the label font come from [OpenFreeMap](https://openfreemap.org/) under its [terms](https://openfreemap.org/tos/), built from OpenStreetMap by [OpenMapTiles](https://openmaptiles.org/), and the map credits both on screen. The day and night styles are recoloured from OpenFreeMap's Positron, which is BSD-3-Clause code with a CC BY 4.0 design by OpenMapTiles and CARTO.

The code is MIT licensed (see [LICENSE](LICENSE)).
