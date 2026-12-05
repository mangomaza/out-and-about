import { describe, expect, it } from 'vitest'
import {
  cacheKeyFor,
  isHandled,
  networkFirst,
  oldCaches,
  type Store,
} from './offline.ts'

const SCOPE = 'https://mangomaza.github.io/out-and-about/'
const PLACES = `${SCOPE}places.json`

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

  it("keeps the query on everything that isn't a page", () => {
    const url = `${PLACES}?v=2`
    expect(cacheKeyFor({ mode: 'cors', url })).toBe(url)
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
    // A page from an older deploy asks for its old hashed files, which the new deploy no longer has
    const script = `${SCOPE}assets/index-old.js`
    const { saved, store } = fakeStore({ [script]: 'old code' })
    const result = networkFirst(
      script,
      async () => new Response('Not found', { status: 404 }),
      store,
      never,
    )
    expect(await (await result.response).text()).toBe('old code')
    await result.saved
    expect(await saved.get(script)?.text()).toBe('old code')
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
