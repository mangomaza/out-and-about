import { describe, expect, it, vi } from 'vitest'
import type { Event } from './event.ts'
import type { LatLon } from './distance.ts'
import { keyOf } from './pick-key.ts'
import type { Place, Suburb } from './place.ts'
import { roundsOf } from './ranking.ts'
import { loadMode, saveMode } from './remembered.ts'
import {
  afterSwitch,
  closestSuburb,
  describeShared,
  readLink,
  readSharedRound,
  roundToShare,
  sendRound,
  sharedChoices,
  stillOn,
  withoutSharedParams,
} from './shared-round.ts'
import type { Choices } from './widen.ts'

const SITE = 'https://mangomaza.github.io/out-and-about/'

const fremantle: Suburb = { name: 'Fremantle', lat: -32.05341, lon: 115.75862 }
const northbridge: Suburb = {
  name: 'Northbridge',
  lat: -31.94765,
  lon: 115.85844,
}
const cottesloe: Suburb = { name: 'Cottesloe', lat: -31.99631, lon: 115.75852 }
const suburbs = [cottesloe, fremantle, northbridge]

// Where the phone is, about 1.3 km from Fremantle's point and closer to it than any other suburb's
const phone = { lat: -32.0561234, lon: 115.7449876 }

const bathers: Place = {
  id: 'way/4242',
  kind: 'beach',
  name: 'Bathers Beach',
  lat: -32.0566,
  lon: 115.7444,
}
const gino: Place = {
  id: 'node/77',
  kind: 'cafe',
  name: "Gino's",
  lat: -32.0545,
  lon: 115.7472,
}

const comedy: Event = {
  id: 'eventfinda:405297:2026-12-07T19:00',
  kind: 'event',
  name: 'The Speakeasy Comedy Club',
  start: '2026-12-07T19:00:00+08:00',
  end: '2026-12-07T21:00:00+08:00',
  allDay: false,
  venue: 'Navy Club',
  lat: -32.0551,
  lon: 115.7458,
  price: 'paid',
  url: 'https://www.eventfinda.com.au/2026/the-speakeasy-comedy-club/perth',
  source: 'eventfinda',
  credit: 'Powered by Eventfinda',
}
// The same show the next night
const comedyTuesday: Event = {
  ...comedy,
  id: 'eventfinda:405297:2026-12-08T19:00',
  start: '2026-12-08T19:00:00+08:00',
  end: '2026-12-08T21:00:00+08:00',
}

const sixPm = new Date('2026-12-07T18:00:00+08:00')

// Rounds that come out the same wherever they're measured from
const always = (ids: string[]) => () => [ids.map((id) => ({ ...bathers, id }))]

const linkFor = (ids: string[], mode = 'walk', when = 'now') =>
  roundToShare(
    SITE,
    suburbs,
    {
      here: phone,
      round: 0,
      mode: mode as Choices['mode'],
      when: when as Choices['when'],
    },
    always(ids),
  )

const searchOf = (url: string | undefined) => new URL(url ?? SITE).search

describe('closestSuburb', () => {
  it('finds the suburb whose point is closest', () => {
    expect(closestSuburb(suburbs, phone)).toBe(fremantle)
    expect(closestSuburb(suburbs, { lat: -31.95, lon: 115.86 })).toBe(
      northbridge,
    )
  })

  it('has nothing when there are no suburbs', () => {
    expect(closestSuburb([], phone)).toBeUndefined()
  })
})

describe('roundToShare', () => {
  it('links to the picks on screen in their order, with the mode and when', () => {
    const link = linkFor([bathers.id, comedy.id, gino.id], 'drive', 'weekend')
    expect(link?.url).toBe(
      `${SITE}?picks=way%2F4242,eventfinda%3A405297%3A2026-12-07T19%3A00,node%2F77` +
        '&at=-32.05341,115.75862&mode=drive&when=weekend',
    )
  })

  it("sends the closest suburb's point and never the phone's own position", () => {
    const url = linkFor([bathers.id])?.url ?? ''
    expect(url).not.toContain('-32.0561')
    expect(url).not.toContain('115.7449')
    expect(readSharedRound(searchOf(url))?.at).toEqual({
      lat: fremantle.lat,
      lon: fremantle.lon,
    })
  })

  it("only ever sends one of the suburbs' points, wherever the phone is", () => {
    const points = suburbs.map(({ lat, lon }) => ({ lat, lon }))
    for (let step = 0; step < 50; step++) {
      const here = {
        lat: -32.1 + step * 0.004321,
        lon: 115.7 + step * 0.003579,
      }
      const url = roundToShare(
        SITE,
        suburbs,
        { here, round: 0, mode: 'walk', when: 'now' },
        always([bathers.id]),
      )?.url
      expect(points).toContainEqual(readSharedRound(searchOf(url))?.at)
    }
  })

  it('rounds the point to 5 decimal places, the way the suburb list stores it', () => {
    const rough: Suburb = { name: 'Rough', lat: -32.0534149, lon: 115.758621 }
    const url = roundToShare(
      SITE,
      [rough],
      { here: phone, round: 0, mode: 'walk', when: 'now' },
      always([bathers.id]),
    )?.url
    expect(url).toContain('&at=-32.05341,115.75862&')
  })

  it('keeps to a round of 4', () => {
    const ids = ['way/1', 'way/2', 'way/3', 'way/4', 'way/5']
    expect(readSharedRound(searchOf(linkFor(ids)?.url))?.ids).toEqual(
      ids.slice(0, 4),
    )
  })

  it('names the suburb in the title', () => {
    expect(linkFor([bathers.id])?.title).toBe(
      'Out and About picks near Fremantle',
    )
  })

  it('has no link without any suburbs to send instead of the phone', () => {
    expect(
      roundToShare(
        SITE,
        [],
        { here: phone, round: 0, mode: 'walk', when: 'now' },
        always([bathers.id]),
      ),
    ).toBeUndefined()
  })
})

describe('roundToShare from the suburb rather than the phone', () => {
  // Fremantle's point is closest for both, but they're about 300 m apart
  const byBathers = { lat: -32.0563, lon: 115.7441 }
  const byGino = { lat: -32.0541, lon: 115.7478 }
  const roundsFrom = (from: LatLon) => roundsOf([bathers, gino], from, 'walk')
  const shareFrom = (here: LatLon, round = 0) =>
    roundToShare(
      SITE,
      suburbs,
      { here, round, mode: 'walk', when: 'now' },
      roundsFrom,
    )

  it("ranks the round again from the suburb's point", () => {
    const measuredFrom: LatLon[] = []
    roundToShare(
      SITE,
      suburbs,
      { here: phone, round: 0, mode: 'walk', when: 'now' },
      (from) => {
        measuredFrom.push(from)
        return [[bathers]]
      },
    )
    expect(measuredFrom).toEqual([{ lat: fremantle.lat, lon: fremantle.lon }])
  })

  it('gives the same link from two spots near one suburb, though their own picks differ', () => {
    expect(roundsFrom(byBathers)[0]).toEqual([bathers, gino])
    expect(roundsFrom(byGino)[0]).toEqual([gino, bathers])
    expect(shareFrom(byBathers)?.url).toBe(shareFrom(byGino)?.url)
    expect(readSharedRound(searchOf(shareFrom(byBathers)?.url))?.ids).toEqual([
      gino.id,
      bathers.id,
    ])
  })

  it("sends the round that's on screen, going round like Shuffle does", () => {
    const rounds = [[{ ...bathers, id: 'way/1' }], [{ ...gino, id: 'way/2' }]]
    const idsAt = (round: number) =>
      readSharedRound(
        searchOf(
          roundToShare(
            SITE,
            suburbs,
            { here: phone, round, mode: 'walk', when: 'now' },
            () => rounds,
          )?.url,
        ),
      )?.ids
    expect(idsAt(1)).toEqual(['way/2'])
    expect(idsAt(2)).toEqual(['way/1'])
  })

  it('sends an event as its listing, so it still finds the show another day', () => {
    const link = roundToShare(
      SITE,
      suburbs,
      { here: phone, round: 0, mode: 'walk', when: 'now' },
      () => [[comedy, bathers]],
    )
    expect(readSharedRound(searchOf(link?.url))?.ids).toEqual([
      comedy.url,
      bathers.id,
    ])
  })

  it("has no link when nothing's in range of the suburb's point", () => {
    expect(
      roundToShare(
        SITE,
        suburbs,
        { here: phone, round: 0, mode: 'walk', when: 'now' },
        () => [],
      ),
    ).toBeUndefined()
  })
})

describe('readSharedRound', () => {
  it('reads back the link it built, with every kind of id intact', () => {
    const ids = [
      'node/10048389907',
      'eventfinda:405297:2026-12-07T09:30',
      'city-of-perth:EV-2026/327:2026-12-05',
      // A Visit Perth path can have its own escapes, and a comma or an ampersand would be legal too
      'visit-perth:whats-on/carols,%20lights&more:2026-12-07T19:00',
    ]
    const link = linkFor(ids, 'drive', 'weekend')
    expect(readSharedRound(searchOf(link?.url))).toEqual({
      ids,
      at: { lat: fremantle.lat, lon: fremantle.lon },
      mode: 'drive',
      when: 'weekend',
    })
  })

  it('reads back a round shared from Tonight', () => {
    const link = linkFor([bathers.id, gino.id], 'walk', 'tonight')
    expect(link?.url).toContain('&mode=walk&when=tonight')
    expect(readSharedRound(searchOf(link?.url))).toEqual({
      ids: [bathers.id, gino.id],
      at: { lat: fremantle.lat, lon: fremantle.lon },
      mode: 'walk',
      when: 'tonight',
    })
  })

  it('falls back to the normal screen when a param is missing or junk', () => {
    const at = 'at=-32.05341,115.75862'
    for (const search of [
      '',
      `?${at}`,
      `?picks=way%2F1&${at}&mode=walk`,
      `?picks=way%2F1&${at}&when=now`,
      `?picks=way%2F1&mode=walk&when=now`,
      `?${at}&mode=walk&when=now`,
      `?picks=&${at}&mode=walk&when=now`,
      `?picks=,,&${at}&mode=walk&when=now`,
      `?picks=way%2F1&${at}&mode=bike&when=now`,
      `?picks=way%2F1&${at}&mode=walk&when=tomorrow`,
      `?picks=way%2F1&at=-32.05&mode=walk&when=now`,
      `?picks=way%2F1&at=abc,115.7&mode=walk&when=now`,
      `?picks=way%2F1%E0%A4&${at}&mode=walk&when=now`,
    ]) {
      expect(readSharedRound(search)).toBeUndefined()
    }
  })

  it('skips empty ids and repeats, and keeps at most 4', () => {
    const search =
      '?picks=way%2F1,,way%2F1,way%2F2,way%2F3,way%2F4,way%2F5' +
      '&at=-32.05341,115.75862&mode=walk&when=now'
    expect(readSharedRound(search)?.ids).toEqual([
      'way/1',
      'way/2',
      'way/3',
      'way/4',
    ])
  })
})

describe('readLink', () => {
  it("opens a shared round, whose at isn't a demo spot", () => {
    const { shared, demo } = readLink(searchOf(linkFor([bathers.id])?.url))
    expect(shared?.ids).toEqual([bathers.id])
    expect(demo).toBeUndefined()
  })

  it('still takes ?at= on its own as the demo spot', () => {
    expect(readLink('?at=-31.95,115.86')).toEqual({
      demo: { lat: -31.95, lon: 115.86 },
    })
  })

  it("gives a broken shared link the normal screen from the phone's location", () => {
    expect(readLink('?picks=way%2F1&at=-32.05341,115.75862')).toEqual({})
  })

  it('has nothing for the plain address', () => {
    expect(readLink('')).toEqual({ demo: undefined })
  })
})

describe('withoutSharedParams', () => {
  it('drops the shared round and keeps anything else on the address', () => {
    expect(
      withoutSharedParams(
        `${SITE}?picks=way%2F1&at=-32.05341,115.75862&mode=walk&when=now&debug=1#top`,
      ),
    ).toBe(`${SITE}?debug=1#top`)
  })

  it('goes back to the plain address', () => {
    expect(withoutSharedParams(linkFor([bathers.id])?.url ?? '')).toBe(SITE)
  })
})

describe('stillOn', () => {
  const show = keyOf(comedy)

  it('keeps the picks in the order they were sent', () => {
    expect(
      stillOn(
        [gino.id, show, bathers.id],
        [bathers, gino],
        [comedy],
        'now',
        sixPm,
      ),
    ).toEqual({ picks: [gino, comedy, bathers], finished: 0, missing: 0 })
  })

  it('counts a show whose sessions have all ended as finished', () => {
    const later = new Date('2026-12-07T21:00:00+08:00')
    expect(
      stillOn([show, bathers.id], [bathers], [comedy], 'now', later),
    ).toEqual({ picks: [bathers], finished: 1, missing: 0 })
  })

  it("counts a pick that's missing from today's data as missing, not finished", () => {
    // Like a source that failed at this deploy, or events.json not loading
    expect(stillOn([show, gino.id], [bathers], [], 'now', sixPm)).toEqual({
      picks: [],
      finished: 0,
      missing: 2,
    })
    expect(stillOn([bathers.id, 'way/9'], [bathers], [], 'now', sixPm)).toEqual(
      { picks: [bathers], finished: 0, missing: 1 },
    )
  })

  it("keeps an event that's on right now", () => {
    const halfway = new Date('2026-12-07T20:00:00+08:00')
    expect(stillOn([show], [], [comedy], 'now', halfway).picks).toEqual([
      comedy,
    ])
  })

  it("shows a shared show's next session once the one that was sent is over", () => {
    const tuesday = new Date('2026-12-08T12:00:00+08:00')
    expect(
      stillOn([show], [], [comedy, comedyTuesday], 'now', tuesday),
    ).toEqual({ picks: [comedyTuesday], finished: 0, missing: 0 })
  })

  it("still opens an old link with a session's id, as the show's next session", () => {
    const tuesday = new Date('2026-12-08T12:00:00+08:00')
    expect(
      stillOn([comedy.id], [], [comedyTuesday], 'now', tuesday).picks,
    ).toEqual([comedyTuesday])
  })
})

describe('describeShared', () => {
  it('says how many were shared', () => {
    expect(describeShared(3, 0, 0)).toEqual({
      spoken: '3 picks shared with you.',
    })
    expect(describeShared(1, 0, 0)).toEqual({
      spoken: '1 pick shared with you.',
    })
  })

  it('notes how many have finished', () => {
    expect(describeShared(3, 1, 0)).toEqual({
      note: '1 of these has finished.',
      spoken: '3 picks shared with you. 1 of these has finished.',
    })
    expect(describeShared(2, 2, 0).note).toBe('2 of these have finished.')
  })

  it("notes how many aren't in today's listings, without calling them finished", () => {
    expect(describeShared(3, 0, 1)).toEqual({
      note: "1 of these isn't in today's listings.",
      spoken: "3 picks shared with you. 1 of these isn't in today's listings.",
    })
    expect(describeShared(1, 1, 2).note).toBe(
      "1 of these has finished and 2 aren't in today's listings.",
    )
  })

  it("says when they've all finished", () => {
    expect(describeShared(0, 4, 0)).toEqual({
      note: 'These picks have all finished.',
      spoken: 'These picks have all finished.',
    })
  })

  it("says when none of them are in today's listings", () => {
    expect(describeShared(0, 0, 4).note).toBe(
      "These picks aren't in today's listings.",
    )
    expect(describeShared(0, 1, 3).note).toBe(
      "These picks aren't in today's listings.",
    )
  })
})

describe("a shared round's switches", () => {
  const own: Choices = {
    mode: 'walk',
    when: 'now',
    freeOnly: true,
    show: 'food and drink',
  }
  const driveRound = readSharedRound(
    '?picks=way%2F1&at=-32.05341,115.75862&mode=drive&when=weekend',
  )

  it("show the round's mode and when, with every kind and paid ones too", () => {
    expect(driveRound && sharedChoices(driveRound)).toEqual({
      mode: 'drive',
      when: 'weekend',
      freeOnly: false,
      show: 'all',
    })
  })

  it("put a change on your own choices rather than the round's", () => {
    expect(afterSwitch(own, { when: 'weekend' })).toEqual({
      ...own,
      when: 'weekend',
    })
    expect(afterSwitch(own, { mode: 'drive' }).mode).toBe('drive')
  })

  it("never remember a shared round's mode", () => {
    const stored = new Map([['out-and-about:mode', 'walk']])
    const storage = () => ({
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    })
    const opened = { ...own, mode: loadMode(storage) }
    // Changing Now/This weekend on a Drive round is what App remembers afterwards
    saveMode(storage, afterSwitch(opened, { when: 'now' }).mode)
    expect(loadMode(storage)).toBe('walk')
  })
})

describe('sendRound', () => {
  const round = {
    title: 'Out and About picks near Fremantle',
    url: `${SITE}?picks=way%2F4242&at=-32.05341,115.75862&mode=walk&when=now`,
  }

  it('shares the title and link through the share sheet', async () => {
    const share = vi.fn(async () => undefined)
    const copy = vi.fn(async () => undefined)
    expect(await sendRound(round, share, copy)).toBeUndefined()
    expect(share).toHaveBeenCalledWith(round)
    expect(copy).not.toHaveBeenCalled()
  })

  it('does nothing when the share sheet is closed without sending', async () => {
    const share = vi.fn(() =>
      Promise.reject(new DOMException('Share canceled', 'AbortError')),
    )
    const copy = vi.fn(async () => undefined)
    expect(await sendRound(round, share, copy)).toBeUndefined()
    expect(copy).not.toHaveBeenCalled()
  })

  it("copies the link where there's no share sheet, and says so", async () => {
    const copy = vi.fn(async () => undefined)
    expect(await sendRound(round, undefined, copy)).toBe('Link copied.')
    expect(copy).toHaveBeenCalledWith(round.url)
  })

  it("says when the link couldn't be copied", async () => {
    const copy = () => Promise.reject(new DOMException('', 'NotAllowedError'))
    expect(await sendRound(round, undefined, copy)).toBe(
      "Couldn't copy the link.",
    )
  })
})
