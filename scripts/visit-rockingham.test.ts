import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { collectEvents } from './events.ts'
import { visitRockingham } from './visit-rockingham.ts'

const feed = readFileSync(
  new URL('./fixtures/visit-rockingham.ics', import.meta.url),
  'utf8',
)
const now = new Date('2026-12-14T21:00:00+08:00')

async function read(text = feed, at = now, places: Place[] = []) {
  const log: string[] = []
  const requests: string[] = []
  const reader = visitRockingham({
    now: at,
    places,
    log: (line) => log.push(line),
  })
  const result = await collectEvents(
    [reader],
    async (url) => {
      requests.push(url)
      return new Response(text)
    },
    at,
  )
  return { ...result, requests, log: log.join('\n') }
}

describe('Visit Rockingham', () => {
  it('reads one calendar and counts sessions before deduplication', async () => {
    const { requests, counts, failures, events } = await read()
    expect(requests).toEqual([
      'https://ics.teamup.com/feed/ks7csrj576w6hiq4kn/0.ics',
    ])
    expect(failures).toEqual([])
    expect(counts).toEqual({ 'Visit Rockingham': 7 })
    expect(events.find((event) => event.type === 'tour')).toMatchObject({
      id: 'visit-rockingham:TU2222426672:2026-12-16T18:30',
      name: 'Sea-Doo Christmas Light Cruise',
      start: '2026-12-16T18:30:00+08:00',
      end: '2026-12-16T19:30:00+08:00',
      allDay: false,
      venue: '42 Bakewell Drive, Port Kennedy',
      url: 'https://teamup.com/ks7csrj576w6hiq4kn/events/2222426672',
      source: 'visit-rockingham',
      credit: 'Events from Visit Rockingham',
      price: 'unknown',
    })
  })

  it('unfolds spaces and tabs before reading escaped text and colons', async () => {
    const text = feed
      .replaceAll('\n', '\r\n')
      .replace('Light Cruise', 'Lights: Sea\\,\r\n\t Sky\\; Stars\\nCruise')
    const { events } = await read(text)
    expect(events.find((event) => event.type === 'tour')?.name).toBe(
      'Sea-Doo Christmas Lights: Sea, Sky; Stars Cruise',
    )
    expect(
      events.find((event) => event.name.startsWith('Sunset Sessions')),
    ).toMatchObject({
      name: 'Sunset Sessions at the Cruising Yacht Club (The Cruising Yacht Club of WA)',
      venue: 'The Cruising Yacht Club of WA',
      type: 'live music',
      price: 'paid',
      priceFrom: 5,
    })
  })

  it('keeps an exhibition already underway until the exclusive end date', async () => {
    const { events } = await read()
    expect(events.find((event) => event.allDay)).toMatchObject({
      start: '2026-12-02T00:00:00+08:00',
      end: '2026-12-21T00:00:00+08:00',
      venue: 'Rockingham Arts Centre',
    })
    const later = await read(feed, new Date('2026-12-21T00:00:00+08:00'))
    expect(later.events.some((event) => event.allDay)).toBe(false)
  })

  it('gives the Sunday markets a session each week, including one in progress, and a link without a URL', async () => {
    const { events } = await read(feed, new Date('2026-12-20T10:00:00+08:00'))
    const markets = events.filter((event) => event.name.includes('Rotary'))
    expect(markets.map((event) => event.id)).toEqual([
      'visit-rockingham:TU1936483842:2026-12-20T07:00',
      'visit-rockingham:TU1936483842:2026-12-27T07:00',
    ])
    expect(markets[0]).toMatchObject({
      end: '2026-12-20T12:00:00+08:00',
      venue: 'Kent Street Car Park',
      url: 'https://www.visitrockingham.com.au/events',
    })
  })

  // Turn the City's Pilates class into a market to see which sessions make it past the filter.
  const thursdays = feed
    .replace('Pilates (City of Rockingham)', 'Thursday Market')
    .replace('32°16\'31.1"S 115°43\'43.0"E', 'Bell Park Reserve')
    .replace(
      'CATEGORIES:Workshops & Classes\nDTSTART;TZID=Australia/Perth:20261105',
      'CATEGORIES:Markets & Festivals\nDTSTART;TZID=Australia/Perth:20261105',
    )
  const starts = async (text: string, day: string) =>
    (await read(text, new Date(day + 'T15:00:00+08:00'))).events
      .filter((event) => event.name === 'Thursday Market')
      .map((event) => event.start)

  it('honours both Christmas dates off and the inclusive UTC limit', async () => {
    expect(await starts(thursdays, '2026-12-23')).toEqual([])
    expect(await starts(thursdays, '2027-03-24')).toEqual([
      '2027-03-25T18:00:00+08:00',
    ])
    expect(
      await starts(thursdays.replace('155959Z', '095959Z'), '2027-03-24'),
    ).toEqual([])
    expect(
      await starts(thursdays.replace('155959Z', '100000Z'), '2027-03-24'),
    ).toEqual(['2027-03-25T18:00:00+08:00'])
  })

  it.each([
    'FREQ=MONTHLY',
    'FREQ=WEEKLY;INTERVAL=2',
    'FREQ=WEEKLY\nEXDATE:20261220T070000Z',
  ])('logs and skips an unsupported repeat %s', async (rule) => {
    const { events, log } = await read(
      feed.replace('RRULE:FREQ=WEEKLY\n', 'RRULE:' + rule + '\n'),
    )
    expect(events.some((event) => event.name.includes('Rotary'))).toBe(false)
    expect(log).toContain(
      'unknown times or repeat, left out: Rockingham Rotary',
    )
  })

  it('places a market with the street joined to the venue name', async () => {
    const { events } = await read(feed, new Date('2027-01-09T19:00:00+08:00'))
    expect(
      events.find((event) => event.name === 'TLFM Foodies Market'),
    ).toMatchObject({
      venue: 'Peel Estate Wines',
      type: 'market',
    })
  })

  it('skips the whole series if Teamup moves one occurrence', async () => {
    const { events, log } = await read(
      feed.replace(
        'END:VCALENDAR',
        `BEGIN:VEVENT
UID:TU1936483842
RECURRENCE-ID;TZID=Australia/Perth:20261220T070000
SUMMARY:Moved market
LOCATION:Bell Park Reserve
DTSTART;TZID=Australia/Perth:20261221T070000
DTEND;TZID=Australia/Perth:20261221T120000
END:VEVENT
END:VCALENDAR`,
      ),
    )
    expect(events.some((event) => event.id.includes('TU1936483842'))).toBe(
      false,
    )
    expect(log).toContain('TU1936483842')
  })

  it('finds a named restaurant through the address and suburb in LOCATION', async () => {
    const venue: Place = {
      id: 'node/4646666855',
      name: 'Fathom Brewing',
      kind: 'restaurant',
      suburb: 'Shoalwater',
      lat: -32.29935,
      lon: 115.70981,
    }
    const { events } = await read(
      feed.replace('Christmas Wreath Workshop', 'Christmas Jazz'),
      now,
      [venue, { ...venue, id: 'another', suburb: 'Waikiki', lat: -32.31 }],
    )
    expect(
      events.find((event) => event.name === 'Christmas Jazz'),
    ).toMatchObject({
      venue: 'Fathom Brewing, Shoalwater',
      lat: venue.lat,
      lon: venue.lon,
    })
  })

  it('matches just one local park, otherwise logs the missing venue', async () => {
    const text = feed.replace('Bell Park Reserve', 'Test Park')
    const park: Place = {
      id: 'park',
      name: 'Test Park',
      kind: 'park',
      lat: -32.27,
      lon: 115.73,
      suburb: 'Safety Bay',
    }
    const elsewhere = {
      ...park,
      id: 'elsewhere',
      lat: -31.92,
      suburb: 'Subiaco',
    }
    const { events } = await read(text, now, [elsewhere, park])
    expect(
      events.find((event) => event.name.includes('Twilight')),
    ).toMatchObject({ venue: 'Test Park', lat: park.lat, lon: park.lon })
    const missing = await read(text, now, [elsewhere])
    expect(
      missing.events.some((event) => event.name.includes('Twilight')),
    ).toBe(false)
    expect(missing.log).toContain('Test Park (TLFM Rockingham Twilight Market)')
  })

  it('keeps outings and leaves out programs even when filed under Arts & Culture', async () => {
    const { events, log } = await read()
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(['market', 'live music', 'festival']),
    )
    for (const name of [
      'Christmas Wreath Workshop',
      'Motanka Dolls',
      'Heatwave Awareness',
      'Pilates',
    ]) {
      expect(log).toContain('not an outing, left out: ' + name)
    }
    const november = await read(feed, new Date('2026-11-25'))
    expect(november.log).toContain('not an outing, left out: Bojagi')
    const group = await read(
      feed.replace('Sea-Doo Christmas Light Cruise', 'Writers Group'),
    )
    expect(group.log).toContain('not an outing, left out: Writers Group')
  })

  it('reports a block page as a failure in source health', async () => {
    const { counts, failures } = await read('<html>Check your browser</html>')
    expect(counts).toEqual({ 'Visit Rockingham': 0 })
    expect(failures).toEqual([
      { source: 'Visit Rockingham', reason: 'sent no iCal calendar' },
    ])
  })
})
