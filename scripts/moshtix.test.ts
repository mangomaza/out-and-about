import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FEEDS, moshtixEvents, readMoshtixFeed } from './moshtix.ts'

// Saved from the Moshtix feeds that Mojos' and Freo.Social's own gig pages read on 7 Dec 2026, cut
// to the gigs up to the first one past 17 Dec, without the line-ups, pictures or booking phone
const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/moshtix/${name}.xml`, import.meta.url),
    'utf8',
  )

const [MOJOS, FREO_SOCIAL] = FEEDS.map(({ url }) => url)

// Moshtix, answering from the fixtures, and a 404 for anything else
function fakeMoshtix(
  feeds: Record<string, string> = {
    [MOJOS]: fixture('mojos'),
    [FREO_SOCIAL]: fixture('freo-social'),
  },
) {
  const asked: string[] = []
  const fetcher = async (url: string) => {
    asked.push(url)
    const feed = feeds[url]
    return feed === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(feed, { headers: { 'Content-Type': 'text/xml' } })
  }
  return { asked, fetcher }
}

const on7Dec = new Date('2026-12-07T20:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }
const EVENT = 'https://www.moshtix.com.au/v2/event'

describe('moshtixEvents', () => {
  it("reads each venue's own feed, one after the other", async () => {
    const moshtix = fakeMoshtix()
    await moshtixEvents(quiet).fetchEvents(moshtix.fetcher)

    expect(moshtix.asked).toEqual([MOJOS, FREO_SOCIAL])
  })

  it("keeps each gig in the window on Perth's clock, with its own page and no tracking tag", async () => {
    const events = await moshtixEvents(quiet).fetchEvents(fakeMoshtix().fetcher)

    expect(events.map(({ name }) => name)).toEqual([
      'Mojos Pub Quiz',
      'Mick Thomas’ Roving Commission GoChristmasComeBack',
      "SIOBHAN COTCHIN - 'TOP SHELF' SINGLE LAUNCH",
      'Mojos Pub Quiz',
      'Comfortably Numb - The Music of Pink Floyd',
      'Busby Marou',
      'JAMIE WEBSTER | AUSTRALIAN TOUR',
    ])
    expect(events[1]).toEqual({
      id: 'mojos:200195',
      kind: 'event',
      name: 'Mick Thomas’ Roving Commission GoChristmasComeBack',
      type: 'live music',
      start: '2026-12-11T20:00:00+08:00',
      end: '2026-12-11T23:00:00+08:00',
      allDay: false,
      venue: 'Mojos Bar',
      lat: -32.03541,
      lon: 115.75326,
      price: 'unknown',
      url: `${EVENT}/mick-thomas%E2%80%99-roving-commission-gochristmascomeback/200195`,
      source: 'mojos',
      credit: 'Events from Mojos Bar, through Moshtix',
    })
    expect(events[4]).toMatchObject({
      id: 'freo-social:199629',
      venue: 'Freo.Social',
      lat: -32.05469,
      lon: 115.75109,
      source: 'freo-social',
      credit: 'Events from Freo.Social, through Moshtix',
    })
  })

  it('types a quiz as a quiz, and the rest of the live music as gigs whatever their names say', async () => {
    const events = await moshtixEvents(quiet).fetchEvents(fakeMoshtix().fetcher)

    expect(events.map(({ type }) => type)).toEqual([
      'quiz',
      'live music',
      'live music',
      'quiz',
      'live music',
      'live music',
      'live music',
    ])
  })

  it('marks an 18+ night, so With kids never keeps it', async () => {
    const events = await moshtixEvents(quiet).fetchEvents(fakeMoshtix().fetcher)

    expect(events.map(({ adultsOnly }) => adultsOnly ?? false)).toEqual([
      false,
      false,
      true,
      false,
      true,
      true,
      true,
    ])
  })

  it('reads a price or free entry from what the feed says about the gig', async () => {
    const mojos = fixture('mojos').replace(
      "<description>w' Norwood (VIC)</description>",
      '<description>Free Entry</description>',
    )
    const events = await moshtixEvents(quiet).fetchEvents(
      fakeMoshtix({ [MOJOS]: mojos, [FREO_SOCIAL]: fixture('freo-social') })
        .fetcher,
    )

    expect(events[0]).toMatchObject({ price: 'paid', priceFrom: 10 })
    expect(events[1]).toMatchObject({ price: 'free' })
    expect(events[4]).toMatchObject({ price: 'unknown' })
  })

  it('marks a gig with no finish time as a guess, and one with a finish time as real', async () => {
    const mojos = fixture('mojos').replace(
      /<moshtix:eventfinishdatetime>[^<]*<\/moshtix:eventfinishdatetime>/,
      '<moshtix:eventfinishdatetime></moshtix:eventfinishdatetime>',
    )
    const events = await moshtixEvents(quiet).fetchEvents(
      fakeMoshtix({ [MOJOS]: mojos, [FREO_SOCIAL]: fixture('freo-social') })
        .fetcher,
    )
    expect(events[0].endGuessed).toBe(true)
    expect(events[1]).not.toHaveProperty('endGuessed')
  })

  it('leaves out sold out gigs, ones that are not on sale, and anything at another venue', async () => {
    const lines: string[] = []
    const mojos = fixture('mojos')
      .replace(
        '<moshtix:soldout>false</moshtix:soldout>',
        '<moshtix:soldout>true</moshtix:soldout>',
      )
      .replace(
        '<moshtix:eventstatus>live</moshtix:eventstatus>\n      <moshtix:eventstartdatetime>Fri, 11 Dec',
        '<moshtix:eventstatus>cancelled</moshtix:eventstatus>\n      <moshtix:eventstartdatetime>Fri, 11 Dec',
      )
    const freoSocial = fixture('freo-social').replace(
      '<moshtix:venuetitle>FREO.SOCIAL, FREMANTLE, PERTH</moshtix:venuetitle>',
      '<moshtix:venuetitle>Freo.Social Courtyard, Fremantle</moshtix:venuetitle>',
    )
    const events = await moshtixEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(
      fakeMoshtix({ [MOJOS]: mojos, [FREO_SOCIAL]: freoSocial }).fetcher,
    )

    expect(events).toHaveLength(4)
    expect(lines).toContain(
      'Mojos Bar, sold out or not on, left out: Mojos Pub Quiz (sold out), Mick Thomas’ Roving Commission GoChristmasComeBack (cancelled)',
    )
    expect(lines).toContain(
      'Freo.Social, at another venue, left out: Comfortably Numb - The Music of Pink Floyd (Freo.Social Courtyard, Fremantle)',
    )
  })

  it('says how many each feed listed and kept, and how long it took', async () => {
    const lines: string[] = []
    await moshtixEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeMoshtix().fetcher)

    expect(lines).toContain(
      'Mojos Bar listed 5 gigs, 4 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      'Freo.Social listed 4 gigs, 3 of them on by 2026-12-17',
    )
    expect(lines.at(-1)).toMatch(
      /^Moshtix venues kept 7 sessions, and took 2 requests in [\d.]+ s$/,
    )
  })

  it('keeps the other venue when one feed fails, and fails only when both do', async () => {
    const lines: string[] = []
    const events = await moshtixEvents({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeMoshtix({ [MOJOS]: fixture('mojos') }).fetcher)

    expect(events).toHaveLength(4)
    expect(lines).toContain('Freo.Social failed: answered 404 Not Found')
    await expect(
      moshtixEvents(quiet).fetchEvents(fakeMoshtix({}).fetcher),
    ).rejects.toThrow('every feed failed, like answered 404 Not Found')
  })
})

describe('readMoshtixFeed', () => {
  it('reads each gig in a feed', () => {
    const gigs = readMoshtixFeed(fixture('freo-social'))

    expect(gigs).toHaveLength(4)
    expect(gigs[0]).toEqual({
      id: '199629',
      name: 'Comfortably Numb - The Music of Pink Floyd',
      url: `${EVENT}/comfortably-numb-the-music-of-pink-floyd/199629`,
      about: 'Door Time: 7:30 PM',
      category: 'Live Music',
      status: 'live',
      soldOut: false,
      start: new Date('2026-12-11T19:30:00+08:00'),
      end: new Date('2026-12-11T23:00:00+08:00'),
      venue: 'FREO.SOCIAL, FREMANTLE, PERTH',
      adultsOnly: true,
    })
  })

  it('fails with why when the page is not a feed', () => {
    expect(() => readMoshtixFeed('<html>Blocked</html>')).toThrow(
      'sent a page that is not a feed',
    )
  })
})
