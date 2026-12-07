export const CACHE_PREFIX = 'out-and-about-'

// The real Cache fits this, and the tests use a Map
export interface Store {
  match(key: string): Promise<Response | undefined>
  put(key: string, response: Response): Promise<void>
}

// Only the app's own files. Maps links go straight out, and so does anything
// else on mangomaza.github.io, since that address is shared with other projects
export function isHandled(
  request: Pick<Request, 'method' | 'url'>,
  scope: string,
): boolean {
  return request.method === 'GET' && request.url.startsWith(scope)
}

// The query doesn't change the page, whether it's ?at= or a shared round's ?picks=, so every address
// finds the one cached copy
export function cacheKeyFor(request: Pick<Request, 'mode' | 'url'>): string {
  if (request.mode !== 'navigate') return request.url
  const url = new URL(request.url)
  url.search = ''
  return url.href
}

// Vite only puts hashed files in assets/, and a hashed name never changes what's
// in it, since a new deploy's page asks for new names. The place photos are named
// after their Commons sha1 the same way, and there are too many to cache at
// install, so each one gets cached the first time it's seen (ADR-011).
export function isHashed(url: string, scope: string): boolean {
  return url.startsWith(`${scope}assets/`) || url.startsWith(`${scope}photos/`)
}

// Other projects on the same address share its CacheStorage, so only this app's caches go
export function oldCaches(names: string[], current: string): string[] {
  return names.filter(
    (name) => name.startsWith(CACHE_PREFIX) && name !== current,
  )
}

// The real Cache fits this too
export interface OldStore extends Store {
  keys(): Promise<readonly { url: string }[]>
}

// The map's files only get cached once the Map tab's been opened, so each new build's cache starts
// without them. Copying across the ones it still uses means a deploy doesn't cost another 450 KB
// download, since MapLibre's files keep their names until MapLibre changes (ADR-032).
export async function carryOver(
  old: OldStore,
  into: Store,
  keep: ReadonlySet<string>,
): Promise<void> {
  for (const { url } of await old.keys()) {
    if (!keep.has(url)) continue
    const response = await old.match(url)
    if (response) await into.put(url, response)
  }
}

interface Answer {
  response: Response
  copy: Response | undefined
}

interface Fetched {
  answered: Promise<Answer>
  saved: Promise<void>
}

type Served = { response: Promise<Response>; saved: Promise<void> }

function fetchAndKeep(
  key: string,
  network: () => Promise<Response>,
  store: Promise<Store>,
): Fetched {
  const answered = network().then((response) => ({
    response,
    // Copied before the page reads it, since a body can only be read once
    copy: response.ok ? response.clone() : undefined,
  }))
  const saved = answered.then(
    async ({ copy }) => {
      if (copy) await (await store).put(key, copy)
    },
    () => undefined,
  )
  return { answered, saved }
}

export function cacheFirst(
  key: string,
  network: () => Promise<Response>,
  store: Promise<Store>,
): Served {
  const found = store
    .then((cache) => cache.match(key))
    .then((cached) => (cached ? { cached } : fetchAndKeep(key, network, store)))
  return {
    response: found.then(async (hit) =>
      'cached' in hit ? hit.cached : (await hit.answered).response,
    ),
    saved: found.then((hit) => ('saved' in hit ? hit.saved : undefined)),
  }
}

// The network's answer wins whenever it's a good one, so an online phone always
// gets the latest deploy. The cache steps in when the network fails, answers
// with an error, or is still going when `slow` resolves.
export function networkFirst(
  key: string,
  network: () => Promise<Response>,
  store: Promise<Store>,
  slow: Promise<void>,
): Served {
  const { answered, saved } = fetchAndKeep(key, network, store)
  return { response: respond(key, answered, store, slow), saved }
}

// A redirect is the server's answer too, so the browser gets to follow it
// instead of being shown the cached page
function isAnswer(response: Response): boolean {
  return response.ok || response.type === 'opaqueredirect'
}

async function respond(
  key: string,
  answered: Promise<Answer>,
  store: Promise<Store>,
  slow: Promise<void>,
): Promise<Response> {
  const first = await Promise.race([
    answered.then(
      ({ response }) => response,
      () => undefined,
    ),
    slow.then(() => undefined),
  ])
  if (first && isAnswer(first)) return first

  const cached = await (await store).match(key)
  if (cached) return cached
  return (await answered).response
}
