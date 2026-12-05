# Interview notes

## 30-second pitch

Out and About is a phone web app that answers "what can we do near here tonight?" in Perth. It finds where you are and shows a few good parks, lookouts, walking trails and beaches nearby, with a shuffle and a tap to open each one in Maps. There's no server and no API bill. A weekly GitHub Action pulls the places from OpenStreetMap and the ranking runs on the phone. The interesting part was the data, since most of OpenStreetMap's 2,223 Perth parks are patches of grass and Perth Zoo tags its tiger enclosure as a lookout.

## 2-minute walkthrough

It's a static React and TypeScript site on GitHub Pages. Once a week an Action asks Overpass, OpenStreetMap's query API, for every named park, nature reserve, lookout, beach and walk route in the metro area, Two Rocks to Singleton. It commits the raw answer to a `data` branch, so main only changes through PRs and each week's commit shows what changed. On deploy, a build step trims that file down. It drops parks and reserves under 3 hectares unless they have a Wikipedia or Wikidata link, merges the duplicates OpenStreetMap has, and strips the park outlines, so the phone gets a small JSON file.

On the phone, the app gets your location, keeps what's within 2 km for a walk or 15 km for a drive, and builds shuffle rounds by kind, so you get a mix instead of five parks. Each round takes the next of each kind, tops up to three with at most two of a kind, and never repeats a place until it wraps around. Each pick shows a rough time and opens in Google Maps, with an Apple Maps link as the fallback.

With more time, I'd add real travel times. That needs a routing API with a key, which means a small backend, and that's slice 2 along with weekend events and a budget.

## Technical deep-dive

- **No server (ADR-001).** The data changes weekly and the ranking is cheap, so a static site does the job for free, and your location never leaves the phone. The cost is that anything needing a secret key has to wait for a backend.
- **Data through a build step (ADR-002, ADR-005).** The raw Overpass pull lives on its own branch and gets trimmed at deploy, so changing a filter rule doesn't need a fresh pull from a free shared service. Merging doubles was trickier than it looked. OpenStreetMap splits big parks into pieces with the same name, so the merge chains pieces whose middles are within 4 km or whose outlines touch. A plain 500 m check still showed Bannister Creek twice. The biggest piece keeps its pin, because the first version kept the first piece by id and sent Munday Swamp's link to a 6 ha corner of a 470 ha swamp. Trimming takes the app's data from about 500 KB gzipped to 23 KB.
- **Which places count (ADR-003).** Size from each park's outline, using the shoelace formula on a flattened ring, as a stand-in for "worth the trip", with a Wikipedia or Wikidata link as the escape hatch for small famous ones. Nature reserves come in as walks, and anything inside a zoo gets dropped with a point-in-polygon check rather than a list of names. The first pull with reserves also had land records like "Unnamed WA51385 5(1)(h) Reserve", so the trim drops those by name pattern. Looking at real data after every rule change caught more than the tests did.
- **When the free API is down (ADR-009).** Overpass answered 502 for most of the night the P3 data rules needed a fresh pull. The pull now tries a second public server, and if both fail it waits two minutes and has one more go, which is what got the pull through on its first real run. Both ends have a floor too: the pull won't write fewer than 1,000 places and the trim won't ship fewer than 500, so a bad night or a rule that matches too much fails the job and last week's data stays live.
- **ESLint on TypeScript 6 (ADR-004).** Strict typescript-eslint rules with Prettier kept out of ESLint's way.
- **A rough time instead of routing (ADR-006).** Straight-line distance times 1.3 at walking or driving speed. It's free, instant and private, and it's wrong across the river, which is fine for choosing between three places.
- **Google Maps first, Apple as a link (ADR-007).** A website can't detect installed apps, so it's two honest links instead of a fallback hack that flashes an error page.
- **Shuffle never repeats (ADR-008).** The first version topped up from the closest place overall, and a check over 377 points across Perth showed the first Shuffle repeating at 299 of 340. I changed it to per-kind lines that only move forward, and kept every earlier spec passing.
- **Testing.** The pure functions have Vitest specs (distance, the size filter, point-in-polygon, merging doubles, the ranking, the labels and links, the stored mode and the `?at=` override). The React screen is thin glue, checked by hand at phone size with `?at=` standing in for GPS.
- **Working with Claude Code.** I wrote the P2 specs and made the design calls, and Claude Code wrote most of the code to them. For the bigger P3 PRs, a separate review agent checked each one before it merged, and it caught real bugs, like a data rule that would have crashed the deploy on one badly drawn park.
