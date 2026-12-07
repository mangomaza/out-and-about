import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Suburb } from '../src/place.ts'
import { LIST_URL, quizmeisters } from './quizmeisters.ts'

// Saved from Quiz Meisters' WA list on 7 Dec 2026 and cut to nine of its cards, with only the
// classes and links left on each tag
const LIST = readFileSync(
  new URL('./fixtures/quizmeisters/wa.html', import.meta.url),
  'utf8',
)

function fakeSite(page: string, status = 200) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return url === LIST_URL
      ? new Response(page, { status, headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404, statusText: 'Not Found' })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

// Without Esperance or Cable Beach
const SUBURBS: Suburb[] = [
  { name: 'Scarborough', lat: -31.89489, lon: 115.76385 },
  { name: 'Perth', lat: -31.95589, lon: 115.86059 },
  { name: 'Leederville', lat: -31.93652, lon: 115.84153 },
  { name: 'East Victoria Park', lat: -31.98778, lon: 115.90234 },
  { name: 'Manning', lat: -32.0157, lon: 115.86887 },
  { name: 'Bayswater', lat: -31.91897, lon: 115.91212 },
  { name: 'Northbridge', lat: -31.94754, lon: 115.85704 },
]

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec, suburbs: SUBURBS }

// The Sandbar's card, with one of its hidden badges showing
function sandbarWith(badge: string, shown: string) {
  const start = LIST.indexOf('<a href="/venues/wa-sandbar"')
  const end = LIST.indexOf('</a>', start)
  const card = LIST.slice(start, end).replace(badge, shown)
  return LIST.slice(0, start) + card + LIST.slice(end)
}

describe('quizmeisters', () => {
  it('reads the one list page, with the app as its User-Agent', async () => {
    const site = fakeSite(LIST)
    await quizmeisters(quiet).fetchEvents(site.fetcher)

    expect(site.urls()).toEqual([LIST_URL])
    expect(site.calls[0].headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
  })

  it("makes a free two hour quiz each week on the card's night, linked to the venue's page", async () => {
    const events = await quizmeisters(quiet).fetchEvents(fakeSite(LIST).fetcher)

    expect(events.filter(({ id }) => id.includes('sandbar'))).toEqual([
      {
        id: 'quizmeisters:wa-sandbar:2026-12-08T19:00',
        kind: 'event',
        name: 'Quiz night at Sandbar',
        type: 'quiz',
        start: '2026-12-08T19:00:00+08:00',
        end: '2026-12-08T21:00:00+08:00',
        endGuessed: true,
        allDay: false,
        venue: 'The Sandbar',
        lat: -31.8946,
        lon: 115.75654,
        price: 'free',
        url: 'https://www.quizmeisters.com/venues/wa-sandbar',
        source: 'quizmeisters',
        credit: 'Quiz nights from Quiz Meisters',
      },
      expect.objectContaining({ start: '2026-12-15T19:00:00+08:00' }),
    ])
  })

  it('leaves out venues with no trivia, outside Perth or not in the table, and says so', async () => {
    const lines: string[] = []
    await quizmeisters({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite(LIST).fetcher)

    expect(lines).toEqual(
      expect.arrayContaining([
        'Quiz Meisters listed 8 quiz nights',
        'Quiz Meisters, outside Perth, left out: Spinifex Brewery Cable Beach (Cable Beach)',
        "Quiz Meisters, unknown venues, left out: Baillie Hill (East Victoria Park), Henry M's (Manning)",
        'Quiz Meisters: 10 sessions',
      ]),
    )
  })

  it('leaves out a venue whose trivia is on a break', async () => {
    const page = sandbarWith(
      '<div class="venue-status suspended w-condition-invisible"><div class="thumbnail-start-text">TRIVIA',
      '<div class="venue-status suspended"><div class="thumbnail-start-text">TRIVIA',
    )
    const lines: string[] = []
    const events = await quizmeisters({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite(page).fetcher)

    expect(events.filter(({ id }) => id.includes('sandbar'))).toEqual([])
    expect(lines).toContain(
      'Quiz Meisters, on a break or closed, left out: Sandbar (TRIVIA ON BREAK)',
    )
  })

  it('starts a venue coming back from a break on the day it says', async () => {
    const page = sandbarWith(
      '<div class="venue-status trivia w-condition-invisible">',
      '<div class="venue-status trivia">',
    ).replace('January 6, 2026', 'December 15, 2026')
    const events = await quizmeisters(quiet).fetchEvents(fakeSite(page).fetcher)

    expect(
      events
        .filter(({ id }) => id.includes('sandbar'))
        .map(({ start }) => start),
    ).toEqual(['2026-12-15T19:00:00+08:00'])
  })

  it("fails on a page with no venues, like Cloudflare's check, so the run ships none", async () => {
    const check = '<html><head><title>Just a moment...</title></head></html>'

    await expect(
      quizmeisters(quiet).fetchEvents(fakeSite(check).fetcher),
    ).rejects.toThrow(
      "sent a page with no venues on it, maybe Cloudflare's check",
    )
    await expect(
      quizmeisters(quiet).fetchEvents(fakeSite(check, 403).fetcher),
    ).rejects.toThrow('403')
  })
})
