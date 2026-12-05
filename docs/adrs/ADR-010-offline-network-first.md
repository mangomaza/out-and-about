# ADR-010: Work offline, but network first

## Status

Accepted (decided 6 Dec 2026)

## Context

With no service worker, the home screen app needs signal to open, and a dead spot at a beach car park is exactly where I'd open it. I held it back because a worker that serves from its cache first keeps an old version on the phone until it gets round to updating, and I check the app on my iPhone after every deploy. So the rule is that with signal the app always gets the latest deploy, and the cache only steps in when the network can't answer.

## Decision

A hand-written worker in `src/sw/` builds to `sw.js` at the site root, so its scope covers `/out-and-about/`, and `src/main.tsx` only registers it in a production build. It only handles GET requests under the app's own address, so the maps links and my other projects on `mangomaza.github.io` go straight to the network.

The hashed JS and CSS under `assets/` come from the cache first, and only go to the network when they aren't cached. A hashed name never changes what's in it, and a new deploy's page asks for new names, so they can't go stale.

Everything else (the page, `places.json`, the manifest and icons) goes to the network first, and a good answer gets copied into the cache. That fetch is a plain GET for the same address with `cache: 'no-cache'`, so it skips Pages' 10 minute max-age and asks the server every time, which answers 304 when nothing's changed. If the network fails, answers with an error or hasn't answered after 3 seconds, the cached copy gets served, and a late answer still lands in the cache. A redirect counts as an answer, and a navigation's fetch keeps its redirects manual, since a browser refuses a page whose redirect the worker already followed. Pages only does that today for a folder without its slash, but a custom domain would redirect everything. A navigation ignores the query string, so `?at=-31.96,115.83` and the plain address find the same page.

At install it caches every file the build made, so one visit is enough. A small plugin in `vite.config.ts` builds the worker and puts that list at the top of `sw.js`, and the cache is named from a hash of the list. `skipWaiting` and `clients.claim` let a new worker take over straight away, and it deletes this app's older caches but leaves other projects' alone. The decisions are pure functions in `src/sw/offline.ts` with Vitest tests.

## Consequences

It opens with no signal once it's been opened with some, and a deploy shows up on the very next open with signal, even inside Pages' 10 minute cache, which is what my phone checks need. When nothing's changed, asking costs a 304 with no body. On slow signal it shows the cached version after 3 seconds and has the new one next time. When there's signal but nothing comes back, the page and the places each wait out their 3 seconds while the code comes straight from the cache, so the picks take about 7 seconds, which beats never. The first visit downloads everything twice, about 110 KB gzipped.

iOS keeps a home screen app's storage apart from Safari's, so the worker has to install inside the home screen app, which means opening it once with signal after Add to Home Screen. iOS can also clear a web app's storage when the phone's low on space, and then it needs signal again. A new worker only arrives on a fresh open, so an app iOS kept in memory keeps the version it opened with, the same as before. The 10 minute location re-check runs inside the page and never touches the worker.

Cache first for every file, the usual pattern, is what keeps an old version stuck on the phone. Stale-while-revalidate has the same problem, one open later. My first go sent the hashed files network first too, which added a third 3 second wait for files that can't have changed. Fetching the request as the browser sent it would have left Pages' 10 minute max-age between a deploy and my phone. vite-plugin-pwa with Workbox does all this out of the box, but it brings in a plugin and Workbox's build tooling to replace under 200 lines I can read top to bottom and explain. Staying without a worker was the last option, but dead spots are where I'd use it.
