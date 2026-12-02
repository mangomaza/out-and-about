# Out and About

A web app for your phone that answers "what can we do near here right now?" It works out where you are and picks a few good parks, lookouts, walks and beaches nearby in Perth, with a shuffle button if none of them grab you.

It's being built in slices. Slice 1 is the weekday evening version, so it's all free places with no dates or prices. So far the repo has the scaffold, CI, the deploy and the weekly data pull, and the ranking and the picks screen come next (see [PLAN.md](PLAN.md)). The site is at https://mangomaza.github.io/out-and-about/.

## How it works

There's no server. Once a week a GitHub Action asks OpenStreetMap's Overpass API for every named park, lookout, beach and walk trail between Joondalup and Rockingham, turns the answer into one JSON file and commits it to the `data` branch. The deploy builds the React app with that file in it and puts it on GitHub Pages. The ranking will run on the phone, so your location never leaves it.

```
weekly Action   Overpass -> scripts/fetch-places.ts -> places.json on the data branch
deploy          main + places.json -> vite build -> GitHub Pages
phone           places.json + your location -> ranking -> 3 to 5 picks
```

`scripts/places.ts` does the conversion, and its tests sit next to it. Parks keep their outline so the park filter can work out how big each one is, because most of Perth's 2,200 or so named parks are small suburban reserves. The reasons behind each of these choices are in [docs/adrs](docs/adrs).

## Running it

You need Node 26 (there's an `.nvmrc`).

```
npm ci
npm run fetch-places   # pulls public/places.json from Overpass, takes about a minute
npm run dev
```

CI runs `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.

Please go easy on Overpass. It's a free shared service, so pull the data once and keep the file instead of running the script over and over.

## Data and licence

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence. The code is MIT licensed (see [LICENSE](LICENSE)).
