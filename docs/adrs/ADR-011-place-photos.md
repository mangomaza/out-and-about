# ADR-011: Place photos from Wikimedia Commons, hosted with the app

## Status

Accepted (6 Dec 2026)

## Context

A card with just a name and a drawn scene for its kind doesn't tell you much about whether a park's worth the drive. A real photo does. On 6 Dec, 305 of the 2,851 named places in the box had a `wikidata` tag, and 182 of those items had a P18 image on Wikidata, which points at a file on Wikimedia Commons. OpenStreetMap's own `image` and `wikimedia_commons` tags were only on 8 places. Commons files each come under their own licence, most of them need the author credited, and not all of them are photos (Kings Park's is a satellite render). Whatever the app shows has to work offline (ADR-010), and anything it loads from another server while you're using it tells that server roughly where you are, which is what ADR-001 and ADR-007 keep away from.

## Decision

The weekly pull job runs `scripts/fetch-photos.ts` after the places. It asks Wikidata for each `wikidata` tag's P18 image (`wbgetentities`, 50 ids a call), taking a preferred one if there is one and never a deprecated one, then asks Commons for each file's details (`imageinfo`, 50 a call). It keeps JPEGs that are at least 800 px wide and no wider than 2.5:1, under CC0, public domain, CC BY or CC BY-SA in any version, and a CC BY or BY-SA one also needs an author and a licence link. The author is Commons' Artist field with the HTML taken out. Then it downloads Commons' 960 px thumbnail of each photo it doesn't already have into `photos/` on the data branch, named after the original's Commons sha1 (`<sha1>-960.jpg`), deletes the ones nothing uses any more, and writes `photos.json` with each photo's credit, keyed by Wikidata id. Nothing gets written until Wikimedia has answered everything, so when it fails the photos stay as they were and the run gets a warning. The step can't fail the job either, so the places always go through. The calls use the same User-Agent as Overpass, with the repo's address in it.

The deploy's trim joins `photos.json` onto the shipped places by Wikidata id, leaves out anything on the skip list in `scripts/skipped-photos.ts` (photos that pass the rules but don't show the place, like a sign or a plaque), adds a `photo` with its path, size and credit to each place in `public/places.json`, and copies only those files into the site. The service worker doesn't cache them at install, since there are about 140, but caches each one the first time it's seen, the same as the hashed JS and CSS, because a sha1 name never changes what's in it.

## Consequences

On the 6 Dec data, 173 of 301 Wikidata items got a photo, 154 of the 926 shipped places had one, and 140 still do after the skip list (105 parks, 24 walks, 7 beaches and 4 lookouts). I went through all of them by eye and put 15 on the skip list. The 139 files come to 37 MB, about 270 KB each, and `places.json` goes from 23 to 31 KB gzipped. A phone only downloads the photos of the picks it shows. The data branch grows by about 45 MB once, then by whatever changes each week. The photos sit in a public repo, with their credits next to them in `photos.json`.

I wanted 720 px, but Wikimedia only makes thumbnails at set widths now and answers 400 to anything else, its low quality ones included. 960 is the next one up and suits 350 CSS px on a 3x screen better anyway. 500 would be about a quarter of the size but looks soft on a 3x phone. Re-encoding to 720 would get them to about 100 KB each (18 MB in all), but that needs sharp or something like it, and the pull job is the one with a token that can push, which is why it never runs `npm ci`.

The skip list goes at deploy, like the other taste rules (ADR-005), so a new entry comes off the site on merge instead of waiting for Monday. The licence and size rules run at pull time, so a file that fails them never gets stored. Going by Wikidata id means every piece with the tag gets the photo, but a piece without it doesn't. Yanchep National Park's tag is on the reserve, and the merge keeps the park piece, so it has no photo until the merge carries the tag across. Some Commons files have an Attribution field too, but it holds things like "I, Greg O'Beirne", so the credit is the Artist, the licence and a link to the file's page.

Google Places photos were the other real option, and they'd cover far more places. But they cost money per photo, Google's terms don't let you keep them, and every view would need an API key, so a backend, and would tell Google where you are. Loading the photos straight from Commons (hotlinking) costs nothing to store, but every card would tell Wikimedia roughly where you are, and it breaks offline. Looking the photos up in every deploy would mean every push hits Wikimedia, and a Wikimedia outage would block a code deploy.
