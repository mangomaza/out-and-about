import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withoutDuplicates } from './events.ts'
import { southPerthEvents, timeOf } from './south-perth.ts'

const site = 'https://southperth.wa.gov.au'
const list = `${site}/discover/whats-on/Events`
const expoUrl = `${list}/events-detail/2026/12/11/default-calendar/stronger-together-community-expo`
const breakfastUrl = `${list}/events-detail/2027/01/26/default-calendar/2027-australia-day-morning-ceremony---great-aussie-breakfast`
const soundsUrl = `${list}/events-detail/2027/02/20/default-calendar/2027-south-perth-sounds`

const fixture = (name: string) =>
  readFileSync(
    new URL(`./fixtures/south-perth/${name}.html`, import.meta.url),
    'utf8',
  )

function savedSite({ market = false } = {}) {
  const calls: string[] = []
  const fetcher = async (href: string, init?: RequestInit) => {
    calls.push(href)
    const url = new URL(href)
    expect(url.origin).toBe(site)
    expect(init?.redirect).toBe('error')
    if (href === list || /^\?page=[234]$/.test(url.search)) {
      const page = url.searchParams.get('page') ?? '1'
      // Simulate a page with only cards already seen, including the featured ones.
      const html = fixture(`events-page-${page === '4' ? '3' : page}`)
      return new Response(
        market
          ? html.replace('Christmas Crafts Corner', 'Christmas Market')
          : html,
      )
    }
    const slug = url.pathname.split('/').at(-1)
    if (!slug) throw new Error('Unexpected fixture URL')
    return new Response(fixture(slug))
  }
  return { calls, fetcher }
}

const read = (now: string, log: (line: string) => void = () => {}) =>
  southPerthEvents({ now: new Date(now), pauseMs: 0, log })

describe('southPerthEvents', () => {
  it('reads across pages, dedupes featured cards and logs skipped links without fetching them', async () => {
    const { calls, fetcher } = savedSite()
    const logs: string[] = []
    const events = await read('2026-12-07T08:00:00+08:00', (line) =>
      logs.push(line),
    ).fetchEvents(fetcher)

    expect(calls).toEqual([
      list,
      `${list}?page=2`,
      `${list}?page=3`,
      `${list}?page=4`,
      expoUrl,
    ])
    expect(logs.join('\n')).toMatch(/Humanitix[^\n]*Cricut/i)
    expect(logs.join('\n')).toMatch(/Facebook[^\n]*StrEATs/i)
    expect(logs.join('\n')).toMatch(/landing pages[^\n]*Christmas in the City/i)
    expect(events).toEqual([
      expect.objectContaining({
        name: 'Stronger Together Community Expo',
        start: '2026-12-11T12:00:00+08:00',
        end: '2026-12-11T14:30:00+08:00',
        venue: 'Leisurelife Centre',
        lat: -31.98407,
        lon: 115.89948,
        price: 'free',
        allDay: false,
        source: 'south-perth',
        credit: 'Events from the City of South Perth',
      }),
    ])
    const [expo] = events
    // A co-host listing at the same centre and time should merge.
    expect(
      withoutDuplicates([
        expo,
        {
          ...expo,
          source: 'victoria-park',
          id: 'victoria-park:expo',
          venue: 'Leisurelife Centre, East Victoria Park',
        },
      ]),
    ).toHaveLength(1)
  })

  it('keeps the breakfast free at the flagpole and skips pages past the window', async () => {
    const { calls, fetcher } = savedSite()
    const logs: string[] = []
    const events = await read('2027-01-20T08:00:00+08:00', (line) =>
      logs.push(line),
    ).fetchEvents(fetcher)
    expect(logs.join('\n')).toMatch(
      /not outings[^\n]*Time for Songs and Stories @ Manning Library/,
    )
    expect(
      calls.some((url) =>
        url.endsWith('time-for-songs-and-stories---manning-library'),
      ),
    ).toBe(false)
    expect(calls).toContain(breakfastUrl)
    expect(calls).not.toContain(soundsUrl)
    expect(events).toEqual([
      expect.objectContaining({
        name: expect.stringContaining('Great Aussie Breakfast'),
        start: '2027-01-26T08:00:00+08:00',
        end: '2027-01-26T11:00:00+08:00',
        venue: 'Sir James Mitchell Park - Flagpole',
        lat: -31.97448,
        lon: 115.86135,
        price: 'free',
      }),
    ])
    expect(events[0]).not.toHaveProperty('priceFrom')
  })

  it('keeps South Perth Sounds from the third list page at the Coode Street corner', async () => {
    const { fetcher } = savedSite()
    const events = await read('2027-02-15T08:00:00+08:00').fetchEvents(fetcher)
    expect(events).toEqual([
      expect.objectContaining({
        url: soundsUrl,
        start: '2027-02-20T17:00:00+08:00',
        end: '2027-02-20T20:30:00+08:00',
        lat: -31.97726,
        lon: 115.8648,
      }),
    ])
  })

  it('keeps each remaining day of an all-day outing that started before the window', async () => {
    const { fetcher } = savedSite({ market: true })
    const events = await read('2026-12-21T08:00:00+08:00').fetchEvents(fetcher)
    expect(
      events.map(({ start, end, allDay, price }) => [
        start,
        end,
        allDay,
        price,
      ]),
    ).toEqual([
      ['2026-12-21T00:00:00+08:00', '2026-12-22T00:00:00+08:00', true, 'free'],
      ['2026-12-22T00:00:00+08:00', '2026-12-23T00:00:00+08:00', true, 'free'],
      ['2026-12-23T00:00:00+08:00', '2026-12-24T00:00:00+08:00', true, 'free'],
    ])
  })
})

describe('South Perth times', () => {
  it.each([
    ['12 - 2.30PM', { from: '12:00', to: '14:30' }],
    ['8 - 11AM', { from: '08:00', to: '11:00' }],
    ['10AM - 2PM', { from: '10:00', to: '14:00' }],
    ['10.30 - 11.30AM', { from: '10:30', to: '11:30' }],
    ['11 - 1PM', { from: '11:00', to: '13:00' }],
    ['All day', 'all-day'],
  ])('reads %s', (text, expected) => expect(timeOf(text)).toEqual(expected))
})
