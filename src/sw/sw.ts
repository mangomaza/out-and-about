import {
  CACHE_PREFIX,
  cacheFirst,
  cacheKeyFor,
  carryOver,
  isHandled,
  isHashed,
  networkFirst,
  oldCaches,
} from './offline.ts'

declare const self: ServiceWorkerGlobalScope
// The build puts this at the top of sw.js (vite.config.ts)
declare const __BUILD__: { version: string; files: string[]; later: string[] }

const CACHE = `${CACHE_PREFIX}${__BUILD__.version}`
// Long enough for a slow phone on 4G, short enough that patchy signal doesn't hang the app
const NETWORK_WAIT_MS = 3000

async function precache() {
  const cache = await caches.open(CACHE)
  // reload skips the browser's HTTP cache, so every file comes from the same deploy
  await cache.addAll(
    __BUILD__.files.map((file) => new Request(file, { cache: 'reload' })),
  )
  const later = new Set(
    __BUILD__.later.map((file) => new URL(file, self.registration.scope).href),
  )
  for (const name of oldCaches(await caches.keys(), CACHE)) {
    await carryOver(await caches.open(name), cache, later)
  }
  await self.skipWaiting()
}

async function clearOldCaches() {
  const stale = oldCaches(await caches.keys(), CACHE)
  await Promise.all(stale.map((name) => caches.delete(name)))
  await self.clients.claim()
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// A plain GET for the same address, so it can skip Pages' 10 minute max-age and
// ask the server, which answers 304 when nothing's changed. A navigation's
// redirects stay manual, so the browser gets a redirect it can follow rather
// than a followed one, which it refuses for a page.
function revalidate(request: Request): Promise<Response> {
  return fetch(request.url, { cache: 'no-cache', redirect: request.redirect })
}

self.addEventListener('install', (event) => event.waitUntil(precache()))
self.addEventListener('activate', (event) => event.waitUntil(clearOldCaches()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { scope } = self.registration
  if (!isHandled(request, scope)) return
  const store = caches.open(CACHE)
  const { response, saved } = isHashed(request.url, scope)
    ? cacheFirst(request.url, () => fetch(request), store)
    : networkFirst(
        cacheKeyFor(request),
        () => revalidate(request),
        store,
        wait(NETWORK_WAIT_MS),
      )
  event.respondWith(response)
  event.waitUntil(saved)
})
