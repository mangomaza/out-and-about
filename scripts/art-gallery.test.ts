import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WHATS_ON, artGallery, readWhatsOn, sessionsIn } from './art-gallery.ts'

// Saved from AGWA's what's on page (its Today view) on 7 Dec 2026 and cut to the gallery's hours
// and its ten cards, without the pictures
const page = readFileSync(
  new URL('./fixtures/art-gallery/whats-on.html', import.meta.url),
  'utf8',
)

function fakeSite(html = page) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    return url === WHATS_ON
      ? new Response(html, { headers: { 'Content-Type': 'text/html' } })
      : new Response('', { status: 404, statusText: 'Not Found' })
  }
  return { calls, fetcher }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { log: () => {}, now: on7Dec }

describe('readWhatsOn', () => {
  it('reads each card', () => {
    const cards = readWhatsOn(page)
    expect(cards).toHaveLength(10)
    expect(cards[9]).toEqual({
      name: 'Gallery Highlights | Guided Tours',
      category: 'events',
      free: true,
      when: '1pm Mondays, Wednesdays & Fridays, 11am Tuesdays & Thursdays, 12pm Saturdays and 2pm Sundays',
      url: 'https://artgallery.wa.gov.au/whats-on/events/gallery-highlights-guided-tours/',
    })
  })
})

describe('sessionsIn', () => {
  const dayStarts = (when: string, from: Date, days: number) =>
    sessionsIn(when, from, days).map((start) => start.toISOString())

  it('reads a weekly schedule into its starts over the days asked for', () => {
    expect(
      dayStarts(
        '1pm Mondays, Wednesdays & Fridays, 11am Tuesdays & Thursdays, 12pm Saturdays and 2pm Sundays',
        on7Dec,
        7,
      ),
    ).toEqual([
      '2026-12-07T05:00:00.000Z',
      '2026-12-08T03:00:00.000Z',
      '2026-12-09T05:00:00.000Z',
      '2026-12-10T03:00:00.000Z',
      '2026-12-11T05:00:00.000Z',
      '2026-12-12T04:00:00.000Z',
      '2026-12-13T06:00:00.000Z',
    ])
  })

  it('keeps to the month a weekday is given for', () => {
    expect(
      dayStarts(
        '11am Saturdays in November & Mondays in December',
        new Date('2026-11-27T08:00:00+08:00'),
        11,
      ),
    ).toEqual(['2026-11-28T03:00:00.000Z', '2026-12-07T03:00:00.000Z'])
  })

  it('finds nothing in a run of dates, which has no times', () => {
    expect(sessionsIn('13 December 2025 - 2 May 2027', on7Dec, 10)).toEqual([])
    expect(sessionsIn('Ongoing Display', on7Dec, 10)).toEqual([])
  })
})

describe('artGallery', () => {
  it('makes one request, to the Today view, with the app as its User-Agent', async () => {
    const site = fakeSite()
    await artGallery(quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ url }) => url)).toEqual([WHATS_ON])
    expect(site.calls[0].headers.get('User-Agent')).toMatch(/out-and-about/)
  })

  it('leaves "| Guided Tours" off the name, since the card already says it\'s a tour', async () => {
    const events = await artGallery(quiet).fetchEvents(fakeSite().fetcher)
    expect(events.map(({ name }) => name)).not.toContainEqual(
      expect.stringContaining('Guided Tour'),
    )
    expect(events.map(({ name }) => name)).toContain('Gallery Highlights')
  })

  it("keeps each guided tour in the next 10 days as a free tour, an hour long when the card doesn't say", async () => {
    const events = await artGallery(quiet).fetchEvents(fakeSite().fetcher)
    expect(events[0]).toEqual({
      id: 'art-gallery:no-night-is-long-enough-for-us-to-dream-twice-guided-tours:2026-12-07T11:00',
      kind: 'event',
      name: 'No night is long enough for us to dream twice',
      type: 'tour',
      start: '2026-12-07T11:00:00+08:00',
      end: '2026-12-07T12:00:00+08:00',
      endGuessed: true,
      allDay: false,
      venue: 'Art Gallery of Western Australia',
      lat: -31.95062,
      lon: 115.86094,
      price: 'free',
      url: 'https://artgallery.wa.gov.au/whats-on/events/no-night-is-long-enough-for-us-to-dream-twice-guided-tours/',
      source: 'art-gallery',
      credit: 'Events from the Art Gallery of Western Australia',
    })
    const byName = (name: string) =>
      events
        .filter((event) => event.name.startsWith(name))
        .map(({ start }) => start)
    expect(byName('No night')).toEqual([
      '2026-12-07T11:00:00+08:00',
      '2026-12-14T11:00:00+08:00',
    ])
    expect(byName('Gallery Highlights')).toHaveLength(11)
    expect(byName('Gallery Highlights')[0]).toBe('2026-12-07T13:00:00+08:00')
  })

  it('leaves out the exhibitions, which have no session times, and logs them', async () => {
    const lines: string[] = []
    await artGallery({
      log: (line) => lines.push(line),
      now: on7Dec,
    }).fetchEvents(fakeSite().fetcher)
    expect(lines).toEqual([
      'Art Gallery listed 10 events, 8 of them exhibitions',
      'Art Gallery, no set times, left out: Attachment Styles: Modes of Belonging in Modern and Contemporary Art, I AM: Aboriginal art from the State Art Collection, Tim Burns – The Kinetic Moment, Chivalry is dead?, Baked Goods | a ceramics show, No night is long enough for us to dream twice, Bill’s PC presents Nihaal Faizal, Bruce Asbestos: Cranky Pants',
      'Art Gallery kept 13 sessions from 1 request',
    ])
  })

  it('ends a tour after the length its card gives', async () => {
    const withLength = page.replace(
      '11am Saturdays in November & Mondays in December',
      '11am Saturdays in November & Mondays in December, 45 minutes',
    )
    const [first] = await artGallery(quiet).fetchEvents(
      fakeSite(withLength).fetcher,
    )
    expect(first.end).toBe('2026-12-07T11:45:00+08:00')
    expect(first).not.toHaveProperty('endGuessed')
  })

  it('throws when the page has no cards, so the run warns', async () => {
    await expect(
      artGallery(quiet).fetchEvents(
        fakeSite('<html><body></body></html>').fetcher,
      ),
    ).rejects.toThrow(/no events/)
  })
})
