import {
  CACHE_PREFIX,
  cacheFirst,
  cacheKeyFor,
  isHandled,
  isHashed,
  networkFirst,
  oldCaches,
} from './offline.ts'

declare const self: ServiceWorkerGlobalScope
// The build puts this at the top of sw.js (vite.config.ts)
declare const __BUILD__: { version: string; files: string[] }

const CACHE = `${CACHE_PREFIX}${__BUILD__.version}`
// Long enough for a slow phone on 4G, short enough that patchy signal doesn't hang the app
const NETWORK_WAIT_MS = 3000

async function precache() {
  const cache = await caches.open(CACHE)
  // reload skips the browser's HTTP cache, so every file comes from the same deploy
  await cache.addAll(
    __BUILD__.files.map((file) => new Request(file, { cache: 'reload' })),
  )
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
        () => fetch(request),
        store,
        wait(NETWORK_WAIT_MS),
      )
  event.respondWith(response)
  event.waitUntil(saved)
})
