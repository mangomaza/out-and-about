import { describe, expect, it } from 'vitest'
import {
  cacheFirst,
  cacheKeyFor,
  carryOver,
  isHandled,
  isHashed,
  networkFirst,
  oldCaches,
  type Store,
} from './offline.ts'

const SCOPE = 'https://mangomaza.github.io/out-and-about/'
const PLACES = `${SCOPE}places.json`
const EVENTS = `${SCOPE}events.json`
const WEATHER = `${SCOPE}weather.json`
const SCRIPT = `${SCOPE}assets/index-DSwIh2jf.js`
const PHOTO = `${SCOPE}photos/0a1b2c3d4e5f60718293a4b5c6d7e8f901234567-960-q30.webp`

function fakeStore(entries: Record<string, string> = {}) {
  const saved = new Map(
    Object.entries(entries).map(([key, body]) => [key, new Response(body)]),
  )
  const store: Store = {
    match: async (key) => saved.get(key)?.clone(),
    put: async (key, response) => {
      saved.set(key, response)
    },
  }
  return { saved, store: Promise.resolve(store) }
}

const never = new Promise<void>(() => {})
const alreadySlow = Promise.resolve()

function later<T>() {
  let settle: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => {
    settle = resolve
  })
  return { promise, settle }
}

describe('isHandled', () => {
  it("handles the app's own files", () => {
    expect(isHandled({ method: 'GET', url: PLACES }, SCOPE)).toBe(true)
    expect(isHandled({ method: 'GET', url: EVENTS }, SCOPE)).toBe(true)
    expect(isHandled({ method: 'GET', url: WEATHER }, SCOPE)).toBe(true)
    expect(isHandled({ method: 'GET', url: SCOPE }, SCOPE)).toBe(true)
  })

  it('leaves maps links and other sites alone', () => {
    for (const url of [
      'https://www.google.com/maps/search/?api=1&query=-31.96,115.83',
      'https://maps.apple.com/?ll=-31.96,115.83&q=Kings%20Park',
      'https://www.openstreetmap.org/copyright',
    ]) {
      expect(isHandled({ method: 'GET', url }, SCOPE)).toBe(false)
    }
  })

  it('leaves other projects on the same github.io address alone', () => {
    const url = 'https://mangomaza.github.io/seatwatch/index.html'
    expect(isHandled({ method: 'GET', url }, SCOPE)).toBe(false)
  })

  it('only handles GET', () => {
    expect(isHandled({ method: 'POST', url: PLACES }, SCOPE)).toBe(false)
  })
})

describe('cacheKeyFor', () => {
  it('finds the same page with or without ?at=', () => {
    const url = `${SCOPE}?at=-31.96,115.83`
    expect(cacheKeyFor({ mode: 'navigate', url })).toBe(SCOPE)
    expect(cacheKeyFor({ mode: 'navigate', url: SCOPE })).toBe(SCOPE)
  })

  it("finds the same page for a shared round's link", () => {
    const url = `${SCOPE}?picks=way%2F4242,eventfinda%3A405297%3A2026-12-07T19%3A00&at=-32.05341,115.75862&mode=walk&when=now`
    expect(cacheKeyFor({ mode: 'navigate', url })).toBe(SCOPE)
  })

  it("keeps the query on everything that isn't a page", () => {
    const url = `${PLACES}?v=2`
    expect(cacheKeyFor({ mode: 'cors', url })).toBe(url)
  })
})

describe('isHashed', () => {
  it("picks out the build's hashed JS and CSS", () => {
    expect(isHashed(SCRIPT, SCOPE)).toBe(true)
    expect(isHashed(`${SCOPE}assets/index-D2i_a-YJ.css`, SCOPE)).toBe(true)
  })

  it('picks out the place photos, which are named after their sha1', () => {
    expect(isHashed(PHOTO, SCOPE)).toBe(true)
  })

  it('leaves out the page, the places, the events, the weather and the files from public/', () => {
    for (const file of [
      '',
      '?at=-31.96,115.83',
      'places.json',
      'events.json',
      'weather.json',
      'manifest.webmanifest',
      'icon-192.png',
    ]) {
      expect(isHashed(`${SCOPE}${file}`, SCOPE)).toBe(false)
    }
  })
})

describe('oldCaches', () => {
  it("picks out this app's caches from earlier builds", () => {
    const names = [
      'out-and-about-aaa',
      'out-and-about-bbb',
      'out-and-about-ccc',
    ]
    expect(oldCaches(names, 'out-and-about-bbb')).toEqual([
      'out-and-about-aaa',
      'out-and-about-ccc',
    ])
  })

  it('leaves caches from other apps on the same address alone', () => {
    expect(oldCaches(['seatwatch-v1'], 'out-and-about-bbb')).toEqual([])
  })
})

describe('carryOver', () => {
  const MAPLIBRE = `${SCOPE}assets/maplibre-B0AEejCj.js`
  const OLD_MAP = `${SCOPE}assets/MapView-CfbuNEY9.js`

  function oldStore(entries: Record<string, string>) {
    const { store } = fakeStore(entries)
    return store.then((found) => ({
      ...found,
      keys: async () => Object.keys(entries).map((url) => ({ url })),
    }))
  }

  it("copies the map's files the new build still uses into its cache", async () => {
    const old = await oldStore({ [MAPLIBRE]: 'maplibre', [OLD_MAP]: 'map' })
    const { saved, store } = fakeStore()
    await carryOver(old, await store, new Set([MAPLIBRE]))
    expect([...saved.keys()]).toEqual([MAPLIBRE])
    expect(await saved.get(MAPLIBRE)?.text()).toBe('maplibre')
  })

  it('leaves behind the old code and photos, which the new build lists or caches itself', async () => {
    const old = await oldStore({ [SCRIPT]: 'old code', [PHOTO]: 'photo' })
    const { saved, store } = fakeStore()
    await carryOver(old, await store, new Set([MAPLIBRE]))
    expect(saved.size).toBe(0)
  })
})

describe('networkFirst', () => {
  it("serves the network's answer and keeps a copy", async () => {
    const { saved, store } = fakeStore({ [PLACES]: 'old' })
    const result = networkFirst(
      PLACES,
      async () => new Response('new'),
      store,
      never,
    )
    expect(await (await result.response).text()).toBe('new')
    await result.saved
    expect(await saved.get(PLACES)?.text()).toBe('new')
  })

  it("serves the cached copy when there's no signal", async () => {
    const { store } = fakeStore({ [PLACES]: 'old' })
    const result = networkFirst(
      PLACES,
      () => Promise.reject(new TypeError('Failed to fetch')),
      store,
      never,
    )
    expect(await (await result.response).text()).toBe('old')
  })

  it('serves the last events.json when there is no signal, and the new one when there is', async () => {
    const { saved, store } = fakeStore({ [EVENTS]: 'this morning' })
    const offline = networkFirst(
      EVENTS,
      () => Promise.reject(new TypeError('Failed to fetch')),
      store,
      never,
    )
    expect(await (await offline.response).text()).toBe('this morning')

    const online = networkFirst(
      EVENTS,
      async () => new Response('this afternoon'),
      store,
      never,
    )
    expect(await (await online.response).text()).toBe('this afternoon')
    await online.saved
    expect(await saved.get(EVENTS)?.text()).toBe('this afternoon')
  })

  it("fails like the network does when there's no signal and nothing cached", async () => {
    const result = networkFirst(
      PLACES,
      () => Promise.reject(new TypeError('Failed to fetch')),
      fakeStore().store,
      never,
    )
    await expect(result.response).rejects.toThrow('Failed to fetch')
  })

  it('serves the cached copy when the network is slow, and still saves the late answer', async () => {
    const { saved, store } = fakeStore({ [PLACES]: 'old' })
    const network = later<Response>()
    const result = networkFirst(
      PLACES,
      () => network.promise,
      store,
      alreadySlow,
    )
    expect(await (await result.response).text()).toBe('old')

    network.settle(new Response('new'))
    await result.saved
    expect(await saved.get(PLACES)?.text()).toBe('new')
  })

  it('waits for a slow network when nothing is cached', async () => {
    const network = later<Response>()
    const result = networkFirst(
      PLACES,
      () => network.promise,
      fakeStore().store,
      alreadySlow,
    )
    network.settle(new Response('new'))
    expect(await (await result.response).text()).toBe('new')
  })

  it("serves the cached copy over an error, and doesn't save the error", async () => {
    const { saved, store } = fakeStore({ [PLACES]: 'old' })
    const result = networkFirst(
      PLACES,
      async () => new Response('Unavailable', { status: 503 }),
      store,
      never,
    )
    expect(await (await result.response).text()).toBe('old')
    await result.saved
    expect(await saved.get(PLACES)?.text()).toBe('old')
  })

  it("opens a shared round's link from the cached page when there's no signal", async () => {
    const url = `${SCOPE}?picks=way%2F4242&at=-32.05341,115.75862&mode=walk&when=now`
    const result = networkFirst(
      cacheKeyFor({ mode: 'navigate', url }),
      () => Promise.reject(new TypeError('Failed to fetch')),
      fakeStore({ [SCOPE]: 'the page' }).store,
      never,
    )
    expect(await (await result.response).text()).toBe('the page')
  })

  it('passes a redirect on for the browser to follow, over the cached page', async () => {
    // Only a browser can make one, from a fetch with redirect: 'manual'
    const redirect = {
      ok: false,
      status: 0,
      type: 'opaqueredirect',
    } as Response
    const result = networkFirst(
      SCOPE,
      async () => redirect,
      fakeStore({ [SCOPE]: 'old page' }).store,
      never,
    )
    expect(await result.response).toBe(redirect)
  })

  it('passes an error on when nothing is cached', async () => {
    const { saved, store } = fakeStore()
    const result = networkFirst(
      PLACES,
      async () => new Response('Not found', { status: 404 }),
      store,
      never,
    )
    expect((await result.response).status).toBe(404)
    await result.saved
    expect(saved.has(PLACES)).toBe(false)
  })
})

describe('cacheFirst', () => {
  it('serves a cached hashed file without asking the network', async () => {
    let asked = false
    const result = cacheFirst(
      SCRIPT,
      async () => {
        asked = true
        return new Response('new code')
      },
      fakeStore({ [SCRIPT]: 'code' }).store,
    )
    expect(await (await result.response).text()).toBe('code')
    expect(asked).toBe(false)
  })

  it("fetches a hashed file that isn't cached and keeps a copy", async () => {
    const { saved, store } = fakeStore()
    const result = cacheFirst(SCRIPT, async () => new Response('code'), store)
    expect(await (await result.response).text()).toBe('code')
    await result.saved
    expect(await saved.get(SCRIPT)?.text()).toBe('code')
  })

  it("fails like the network does for a photo that's never been seen, so the card can fall back", async () => {
    const { saved, store } = fakeStore()
    const result = cacheFirst(
      PHOTO,
      () => Promise.reject(new TypeError('Failed to fetch')),
      store,
    )
    await expect(result.response).rejects.toThrow('Failed to fetch')
    await result.saved
    expect(saved.has(PHOTO)).toBe(false)
  })

  it("passes an error on and doesn't keep it", async () => {
    const { saved, store } = fakeStore()
    const result = cacheFirst(
      SCRIPT,
      async () => new Response('Not found', { status: 404 }),
      store,
    )
    expect((await result.response).status).toBe(404)
    await result.saved
    expect(saved.has(SCRIPT)).toBe(false)
  })
})
