import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hbfPark, LIST, readHbfEvent, readHbfEvents } from './hbf-park.ts'

// Saved from HBF Park's upcoming events and two of its event pages on 7 Dec 2026, cut to the list,
// the date and time, the tickets tab and the running times tab
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/hbf-park/${name}.html`, import.meta.url),
    'utf8',
  )

const GLORY = `${LIST}/perth-glory-v-melbourne-city-fc-2627`
const FAN_DAY = `${LIST}/perth-bears-fan-day`
const PAGES: Record<string, string> = {
  [LIST]: fixture('upcoming-events'),
  [GLORY]: fixture('perth-glory-v-melbourne-city-fc'),
  [FAN_DAY]: fixture('perth-bears-fan-day'),
}

// HBF Park's site, answering from the fixtures, and a 404 for anything else
function fakeSite(pages: Record<string, string> = PAGES) {
  const asked: string[] = []
  const fetcher = async (url: string) => {
    asked.push(url)
    const page = pages[url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { asked, fetcher }
}

const on7Dec = new Date('2026-12-07T20:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

describe('hbfPark', () => {
  it('reads the list, then the pages of the events in the window', async () => {
    const site = fakeSite()
    await hbfPark(quiet).fetchEvents(site.fetcher)

    expect(site.asked).toEqual([LIST, GLORY, FAN_DAY])
  })

  it('keeps each event as sport, from its start to when the page says it finishes', async () => {
    const events = await hbfPark(quiet).fetchEvents(fakeSite().fetcher)

    expect(events).toEqual([
      {
        id: 'hbf-park:perth-glory-v-melbourne-city-fc-2627',
        kind: 'event',
        name: 'Perth Glory v Melbourne City FC',
        type: 'sport',
        start: '2026-12-11T18:45:00+08:00',
        end: '2026-12-11T20:30:00+08:00',
        allDay: false,
        venue: 'HBF Park',
        lat: -31.94573,
        lon: 115.86992,
        price: 'paid',
        priceFrom: 25,
        url: GLORY,
        source: 'hbf-park',
        credit: 'Events from HBF Park',
      },
      {
        id: 'hbf-park:perth-bears-fan-day',
        kind: 'event',
        name: 'Perth Bears Fan Day',
        type: 'sport',
        start: '2026-12-12T10:00:00+08:00',
        end: '2026-12-12T13:00:00+08:00',
        allDay: false,
        venue: 'HBF Park',
        lat: -31.94573,
        lon: 115.86992,
        price: 'free',
        url: FAN_DAY,
        source: 'hbf-park',
        credit: 'Events from HBF Park',
      },
    ])
  })

  it('says what it found and how many requests it took', async () => {
    const lines: string[] = []
    await hbfPark({ ...quiet, log: (line) => lines.push(line) }).fetchEvents(
      fakeSite().fetcher,
    )

    expect(lines).toContain(
      'HBF Park listed 3 events, 2 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      'HBF Park event pages: 2 fetched, 0 failed, 2 sessions',
    )
    expect(lines.at(-1)).toMatch(/^HBF Park took 3 requests in [\d.]+ s$/)
  })

  it('leaves out an event the list gives no time for', async () => {
    const lines: string[] = []
    const site = fakeSite({
      ...PAGES,
      [LIST]: PAGES[LIST].replace(
        'Friday 11 December, 6:45pm',
        'Friday 11 December, TBC',
      ),
    })
    const events = await hbfPark({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events.map(({ name }) => name)).toEqual(['Perth Bears Fan Day'])
    expect(lines).toContain(
      'HBF Park, no set times, left out: Perth Glory v Melbourne City FC',
    )
  })

  it('fails with why when the page has no list, or every event page fails', async () => {
    await expect(
      hbfPark(quiet).fetchEvents(
        fakeSite({ [LIST]: '<p>Blocked</p>' }).fetcher,
      ),
    ).rejects.toThrow('sent a page with no events list on it')
    await expect(
      hbfPark(quiet).fetchEvents(fakeSite({ [LIST]: PAGES[LIST] }).fetcher),
    ).rejects.toThrow('every event page failed, like answered 404 Not Found')
  })
})

describe('readHbfEvents', () => {
  it('reads each event in the list once, with its day and time in words', () => {
    const list = fixture('upcoming-events')
    const twice = list.replace(
      '<div class="event-list__cta">',
      `${/<a href[\s\S]*?<\/a>/.exec(list)?.[0]}<div class="event-list__cta">`,
    )

    expect(readHbfEvents(twice)).toEqual([
      {
        name: 'Perth Glory v Melbourne City FC',
        url: GLORY,
        when: 'Friday 11 December, 6:45pm',
      },
      {
        name: 'Perth Bears Fan Day',
        url: FAN_DAY,
        when: 'Saturday 12 December, 10:00am',
      },
      {
        name: 'Perth Glory v Macarthur FC',
        url: `${LIST}/perth-glory-v-macarthur-fc-27`,
        when: 'Friday 8 January, 6:45pm',
      },
    ])
  })
})

describe('hbfPark ends', () => {
  it('marks an event with no finish time as a guess, and one with a finish time as real', async () => {
    const noFinish = fixture('perth-bears-fan-day').replace(
      /Event Finish<\/td><td[^>]*>[^<]*/,
      'Event Finish</td><td>TBC',
    )
    const events = await hbfPark(quiet).fetchEvents(
      fakeSite({ ...PAGES, [FAN_DAY]: noFinish }).fetcher,
    )
    expect(events[0]).not.toHaveProperty('endGuessed')
    expect(events[1]).toMatchObject({
      end: '2026-12-13T00:00:00+08:00',
      endGuessed: true,
    })
  })
})

describe('readHbfEvent', () => {
  it('reads the cheapest ticket and when the event finishes', () => {
    expect(readHbfEvent(fixture('perth-glory-v-melbourne-city-fc'))).toEqual({
      price: { price: 'paid', priceFrom: 25 },
      finish: 20 * 60 + 30,
    })
    expect(readHbfEvent(fixture('perth-bears-fan-day'))).toEqual({
      price: { price: 'free' },
      finish: 13 * 60,
    })
  })
})
