import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EVENTS, readEvents, stateLibrary } from './state-library.ts'

// Saved from the State Library's events page on 7 Dec 2026 and cut to its five cards, each with
// its title, link and dates, without the pictures or blurbs
const page = readFileSync(
  new URL('./fixtures/state-library/events.html', import.meta.url),
  'utf8',
)

function fakeSite(html = page) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return url === EVENTS
      ? new Response(html, { headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404, statusText: 'Not Found' })
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const in20Jan = new Date('2027-01-20T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec }

describe('readEvents', () => {
  it('reads each card with its link and its next start and end', () => {
    const cards = readEvents(page)
    expect(cards.map(({ name }) => name)).toEqual([
      'Shortlist Readers’ Lounge',
      'Libby Reads Online Book Club for WA',
      'Rhyme Time & Play Time',
      'Story Time & Play Time',
      'Songs of the South',
    ])
    expect(cards[0]).toMatchObject({ start: '2026-08-15', end: '2026-12-31' })
    expect(cards[4]).toEqual({
      id: '1693',
      name: 'Songs of the South',
      url: 'https://slwa.wa.gov.au/whats-on/songs-south',
      start: '2027-01-22T18:30:00+08:00',
      end: '2027-01-22T21:30:00+08:00',
    })
  })
})

describe('stateLibrary', () => {
  it('makes one request, with the app as its User-Agent, since its robots.txt asks for 30 seconds between them', async () => {
    const site = fakeSite()
    await stateLibrary(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([EVENTS])
    expect(site.calls[0].headers.get('User-Agent')).toMatch(/out-and-about/)
  })

  it('keeps a session in the next 10 days at the library, with the credit its terms ask for', async () => {
    const events = await stateLibrary({ ...quiet, now: in20Jan }).fetchEvents(
      fakeSite().fetcher,
    )
    expect(events).toEqual([
      {
        id: 'state-library:1693:2027-01-22T18:30',
        kind: 'event',
        name: 'Songs of the South',
        start: '2027-01-22T18:30:00+08:00',
        end: '2027-01-22T21:30:00+08:00',
        allDay: false,
        venue: 'State Library of Western Australia',
        lat: -31.94897,
        lon: 115.86054,
        // The cards don't say, and its pages are 30 seconds apart by its robots.txt
        price: 'unknown',
        url: 'https://slwa.wa.gov.au/whats-on/songs-south',
        source: 'state-library',
        credit: 'Events from the State Library of Western Australia',
      },
    ])
  })

  it('leaves out the storytimes, anything online and a run of days with no times, and logs each', async () => {
    const lines: string[] = []
    const events = await stateLibrary({
      log: (line) => lines.push(line),
      now: on7Dec,
    }).fetchEvents(fakeSite().fetcher)
    expect(events).toEqual([])
    expect(lines).toEqual([
      'State Library listed 5 events, 4 of them on by 2026-12-17',
      'State Library, not outings or online, left out: Libby Reads Online Book Club for WA, Rhyme Time & Play Time, Story Time & Play Time',
      'State Library, no set times, left out: Shortlist Readers’ Lounge',
      'State Library kept 0 sessions from 1 request',
    ])
  })

  it('throws when the page has no events on it, so the run warns', async () => {
    await expect(
      stateLibrary(quiet).fetchEvents(
        fakeSite('<html><body></body></html>').fetcher,
      ),
    ).rejects.toThrow(/no events/)
  })
})
