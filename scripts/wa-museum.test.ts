import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readMuseumEvent, readWhatsOn, waMuseum } from './wa-museum.ts'

// Saved from the WA Museum's what's on lists on 7 Dec 2026 and cut to what the source
// reads: each card's type, title, museum, dates and the list's pager, and
// each event page's dates, note and cost, without the blurbs, images or contact details
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/wa-museum/${name}`, import.meta.url), 'utf8')

const SITE = 'https://visit.museum.wa.gov.au'
const WHATS_ON = `${SITE}/boolabardip/whats-on`
const MARITIME = `${SITE}/maritime/whats-on`
const SHIPWRECKS = `${SITE}/shipwrecks/whats-on`
const COFFEE_CLUB = `${SITE}/maritime/museum-coffee-club`
const HIGHLIGHTS_TOUR = `${SITE}/shipwrecks/highlights-tour`
const SHIPWRECKS_TALK = `${SITE}/shipwrecks/test-talk`
const LATE_NIGHTS = `${SITE}/boolabardip/late-nights-boola-bardip`
const NYUMBI = `${SITE}/boolabardip/nyumbi`
const OCEAN_PANEL = `${SITE}/boolabardip/national-geographic-explorers-our-ocean-panel`

const PAGES: Record<string, string> = {
  [WHATS_ON]: fixture('whats-on.html'),
  [`${WHATS_ON}?page=1`]: fixture('whats-on-2.html'),
  [LATE_NIGHTS]: fixture('late-nights.html'),
  [NYUMBI]: fixture('nyumbi.html'),
  [OCEAN_PANEL]: fixture('ocean-panel.html'),
}

const SAVED_PAGES = {
  ...PAGES,
  [MARITIME]: fixture('maritime-whats-on.html'),
  [`${MARITIME}?page=1`]: fixture('maritime-whats-on-2.html'),
  [SHIPWRECKS]: fixture('shipwrecks-whats-on.html'),
  [COFFEE_CLUB]: fixture('museum-coffee-club.html'),
}

// The saved Shipwrecks tours have no dated sessions. Give one a date so it reaches
// the program filter, and add a made-up talk to exercise the museum's coordinates.
const datedTour = SAVED_PAGES[SHIPWRECKS].replace(
  /(<article [^>]*>[^]*?href="\/shipwrecks\/highlights-tour"[^]*?)(<\/article>)/,
  '$1<div class="field--name-field-dates"><div class="field__item"><time datetime="2026-12-15T10:30:00+08:00"></time></div></div>$2',
)
const talk = datedTour
  .match(/<article [^>]*>[\s\S]*?<\/article>/)?.[0]
  .replace(/data-history-node-id="\d+"/, 'data-history-node-id="999999"')
  .replace('>Tours<', '>Talks<')
  .replace('highlights-tour', 'test-talk')
  .replace('Highlights Tour', 'Shipwrecks Test Talk')
const ALL_MUSEUMS = {
  ...SAVED_PAGES,
  [SHIPWRECKS]: datedTour.replace(
    '</article>',
    `</article>
${talk}`,
  ),
  [SHIPWRECKS_TALK]: SAVED_PAGES[COFFEE_CLUB],
}

// The museum's site, answering from the fixtures, with anything else not found
function fakeSite(pages: Record<string, string> = PAGES) {
  const calls: { url: string; headers: Headers }[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) })
    const page = pages[url]
    return page === undefined
      ? new Response('', { status: 404, statusText: 'Not Found' })
      : new Response(page, { headers: { 'Content-Type': 'text/html' } })
  }
  return { calls, fetcher, urls: () => calls.map(({ url }) => url) }
}

const on7Dec = new Date('2026-12-07T08:00:00+08:00')
const quiet = { pauseMs: 0, log: () => {}, now: on7Dec }

const BOOLA_BARDIP = {
  venue: 'WA Museum Boola Bardip',
  lat: -31.94946,
  lon: 115.8618,
}

describe('waMuseum', () => {
  it('reads all three lists and places each event at its own museum', async () => {
    const site = fakeSite(ALL_MUSEUMS)
    const events = await waMuseum(quiet).fetchEvents(site.fetcher)

    expect(site.urls().slice(0, 4)).toEqual([
      WHATS_ON,
      `${WHATS_ON}?page=1`,
      MARITIME,
      SHIPWRECKS,
    ])
    expect(events).toMatchObject([
      BOOLA_BARDIP,
      BOOLA_BARDIP,
      BOOLA_BARDIP,
      {
        url: COFFEE_CLUB,
        venue: 'WA Maritime Museum',
        lat: -32.05473,
        lon: 115.7389,
      },
      {
        url: SHIPWRECKS_TALK,
        venue: 'WA Shipwrecks Museum',
        lat: -32.05714,
        lon: 115.74248,
      },
    ])
  })

  it('keeps the Maritime Museum Coffee Club with its time and price', async () => {
    const events = await waMuseum(quiet).fetchEvents(
      fakeSite(SAVED_PAGES).fetcher,
    )

    expect(
      events.filter(({ venue }) => venue === 'WA Maritime Museum'),
    ).toEqual([
      expect.objectContaining({
        url: COFFEE_CLUB,
        start: '2026-12-15T10:30:00+08:00',
        end: '2026-12-15T11:15:00+08:00',
        price: 'paid',
        priceFrom: 12,
      }),
    ])
  })

  it('leaves a dated Shipwrecks tour out as a program', async () => {
    const lines: string[] = []
    const site = fakeSite({ ...SAVED_PAGES, [SHIPWRECKS]: datedTour })
    await waMuseum({ ...quiet, log: (line) => lines.push(line) }).fetchEvents(
      site.fetcher,
    )

    expect(site.urls()).not.toContain(HIGHLIGHTS_TOUR)
    expect(lines).toContainEqual(
      expect.stringMatching(/not outings, left out: .*Highlights Tour/),
    )
  })

  it('logs a failed Maritime list and keeps events at the other two museums', async () => {
    const lines: string[] = []
    const site = fakeSite({ ...ALL_MUSEUMS, [MARITIME]: '<p>Blocked</p>' })
    const events = await waMuseum({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    expect(events.map(({ venue }) => venue)).toEqual([
      'WA Museum Boola Bardip',
      'WA Museum Boola Bardip',
      'WA Museum Boola Bardip',
      'WA Shipwrecks Museum',
    ])
    expect(lines).toContainEqual(
      expect.stringMatching(/WA Maritime Museum.*failed.*no events/),
    )
  })

  it('reads the list until it passes the window, then the page of each outing on in the next 10 days, with the app as its User-Agent', async () => {
    const site = fakeSite()
    const events = await waMuseum(quiet).fetchEvents(site.fetcher)

    // Page 2 ends with a workshop on the 19th, after the window, so there's no page 3
    expect(site.urls()).toEqual([
      WHATS_ON,
      `${WHATS_ON}?page=1`,
      MARITIME,
      SHIPWRECKS,
      LATE_NIGHTS,
      NYUMBI,
      OCEAN_PANEL,
    ])
    for (const { headers } of site.calls) {
      expect(headers.get('User-Agent')).toBe(
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      )
    }
    expect(events).toEqual([
      // Its days have no times, and the note says entry's from 5.30pm, with no end
      {
        id: 'wa-museum:4707:2026-12-11T17:30',
        kind: 'event',
        name: 'Late Nights at Boola Bardip',
        start: '2026-12-11T17:30:00+08:00',
        end: '2026-12-12T00:00:00+08:00',
        endGuessed: true,
        allDay: false,
        ...BOOLA_BARDIP,
        price: 'paid',
        priceFrom: 30.4,
        url: LATE_NIGHTS,
        source: 'wa-museum',
        credit: 'Events from the Western Australian Museum',
      },
      {
        id: 'wa-museum:718:2026-12-12T11:00',
        kind: 'event',
        name: 'Nyumbi',
        start: '2026-12-12T11:00:00+08:00',
        end: '2026-12-12T12:00:00+08:00',
        allDay: false,
        ...BOOLA_BARDIP,
        price: 'free',
        url: NYUMBI,
        source: 'wa-museum',
        credit: 'Events from the Western Australian Museum',
      },
      {
        id: 'wa-museum:4547:2026-12-12T19:00',
        kind: 'event',
        name: 'The National Geographic Explorers of Our Ocean Panel',
        type: 'talk',
        start: '2026-12-12T19:00:00+08:00',
        end: '2026-12-12T20:30:00+08:00',
        allDay: false,
        ...BOOLA_BARDIP,
        price: 'paid',
        priceFrom: 15,
        url: OCEAN_PANEL,
        source: 'wa-museum',
        credit: 'Events from the Western Australian Museum',
      },
    ])
  })

  it('says what it left out and why, and how many requests it took', async () => {
    const lines: string[] = []
    await waMuseum({
      ...quiet,
      log: (line) => lines.push(line),
    }).fetchEvents(fakeSite().fetcher)

    expect(lines).toContain(
      'WA Museum Boola Bardip listed 24 events on 2 pages, 18 of them on by 2026-12-17',
    )
    expect(lines).toContain(
      "WA Museum, not outings, left out: Spanish-Guided Highlights Tour, Boola Bardip Aboriginal Tour, 中文导游经典团 | Mandarin-Guided Highlight Tour, German-Guided Highlights Tour, Quiet Mornings, Family Tour: WA Dinosaurs, Happy Mind, Happy Life, Curious Kids: Dino Storytime, We're Going on a Dinosaur Hunt, Dinosaurs Uncovered Bite-Size Talks, Slow Looking Club with Lisa Collyer",
    )
    expect(lines).toContain(
      'WA Museum, no set times, left out: Dinosaurs Uncovered, Illuminate, Celebrating 30 Years of Perth Glory FC, Illuminate: Dinosaurs',
    )
    expect(lines).toContain(
      'WA Museum event pages: 3 fetched, 0 failed, 3 sessions',
    )
    expect(lines.at(-1)).toMatch(/^WA Museum took 7 requests in [\d.]+ s$/)
  })

  it("reads the list's next page while a page ends inside the window, and stops when there's no next page", async () => {
    // Page 2 again, without its pager
    const lastPage = fixture('whats-on-2.html').replace(
      /<nav class="pager"[\s\S]*<\/nav>/,
      '',
    )
    const site = fakeSite({ ...PAGES, [`${WHATS_ON}?page=2`]: lastPage })
    await waMuseum({
      ...quiet,
      now: new Date('2026-12-12T08:00:00+08:00'),
    }).fetchEvents(site.fetcher)

    // The workshop on the 19th is inside the window from the 12th, so there might be more on page 3
    expect(site.urls().slice(0, 3)).toEqual([
      WHATS_ON,
      `${WHATS_ON}?page=1`,
      `${WHATS_ON}?page=2`,
    ])
    expect(site.urls()).not.toContain(`${WHATS_ON}?page=3`)
  })

  it('fails with why when the list has no events on it', async () => {
    const site = fakeSite({ [WHATS_ON]: '<p>Blocked</p>' })

    await expect(waMuseum(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      "sent a what's on page with no events on it",
    )
  })

  it('fails when every event page it asked for failed', async () => {
    const site = fakeSite({
      [WHATS_ON]: PAGES[WHATS_ON],
      [`${WHATS_ON}?page=1`]: PAGES[`${WHATS_ON}?page=1`],
    })

    await expect(waMuseum(quiet).fetchEvents(site.fetcher)).rejects.toThrow(
      'every event page failed, like answered 404 Not Found',
    )
  })
})

describe('readWhatsOn', () => {
  it("reads each card's type, museum and dates, with a run of days as its first and last", () => {
    const page = readWhatsOn(fixture('whats-on.html'), 0)

    expect(page.cards).toHaveLength(12)
    expect(page.cards[2]).toEqual({
      id: '720',
      url: `${SITE}/boolabardip/illuminate`,
      name: 'Illuminate',
      category: 'Special exhibitions',
      museum: 'WA Museum Boola Bardip',
      dates: [
        { start: '2021-12-11', end: '2024-01-05' },
        { start: '2024-01-05', end: '2027-12-31' },
      ],
    })
    expect(page.cards[6].dates[0]).toEqual({
      start: '2026-01-31T15:00:00+08:00',
    })
    expect(page.hasNextPage).toBe(true)
  })

  it('has no next page without a link to it', () => {
    const html = fixture('whats-on-2.html')

    expect(readWhatsOn(html, 1).hasNextPage).toBe(true)
    expect(readWhatsOn(html, 5).hasNextPage).toBe(false)
  })
})

describe('readMuseumEvent', () => {
  const times = (html: string) =>
    readMuseumEvent(html).runs.map(({ start, end }) => [
      start.toISOString(),
      end.toISOString(),
    ])

  it('gives each session its start and end, and the cost under the dates', () => {
    const page = readMuseumEvent(fixture('ocean-panel.html'))

    expect(times(fixture('ocean-panel.html'))).toEqual([
      ['2026-12-12T11:00:00.000Z', '2026-12-12T12:30:00.000Z'],
    ])
    expect(page.cost).toContain('Standard | $25 Concession | $20')
  })

  it('reads the time for days without one from the note under them, on until midnight with no end', () => {
    const withNote = (note: string) =>
      times(
        fixture('late-nights.html').replace(
          /Every Friday Night<br>Entry at 5.30pm, 6pm, 6.30pm and 7pm/,
          note,
        ),
      )[2]

    expect(withNote('Every Friday Night<br>Entry at 5.30pm, 6pm')).toEqual([
      '2026-12-11T09:30:00.000Z',
      '2026-12-11T16:00:00.000Z',
    ])
    expect(withNote('Fridays | 3pm - 4pm')).toEqual([
      '2026-12-11T07:00:00.000Z',
      '2026-12-11T08:00:00.000Z',
    ])
    expect(withNote('Daily | 10.30am -11am')).toEqual([
      '2026-12-11T02:30:00.000Z',
      '2026-12-11T03:00:00.000Z',
    ])
    expect(withNote('Daily | Sunset till late<br>7pm – late')).toEqual([
      '2026-12-11T11:00:00.000Z',
      '2026-12-11T16:00:00.000Z',
    ])
    expect(withNote('Every Friday Night')).toBeUndefined()
  })

  it('marks a session with no end as guessed, and one with an end as real', () => {
    const guessed = (html: string) =>
      readMuseumEvent(html).runs.map(({ endGuessed }) => endGuessed)
    expect(guessed(fixture('late-nights.html'))).toContain(true)
    expect(guessed(fixture('ocean-panel.html'))).toEqual([undefined])
  })

  it('has no sessions for a run of days, like an exhibition', () => {
    const html = fixture('ocean-panel.html').replace(
      /<time datetime="2026-12-12T19:00:00\+08:00">[^<]*<\/time>\s*-\s*<time datetime="2026-12-12T20:30:00\+08:00">/,
      '<time datetime="2026-11-21">Saturday 21 November 2026</time> - <time datetime="2027-04-26">',
    )

    expect(readMuseumEvent(html).runs).toEqual([])
  })
})
