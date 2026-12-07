import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import {
  isSafariTab,
  describeSaved,
  loadSaved,
  savedPicks,
  storeSaved,
  timedBy,
  toggleSaved,
  withListings,
  withoutEnded,
  type Saved,
} from './saved.ts'

const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)

const kingsPark: Place = {
  id: 'way/4242',
  kind: 'park',
  name: 'Kings Park',
  lat: -31.96,
  lon: 115.83,
}

const comedy: Event = {
  id: 'eventfinda:405297:2026-12-11T19:00',
  kind: 'event',
  name: 'The Speakeasy Comedy Club',
  start: '2026-12-11T19:00:00+08:00',
  end: '2026-12-11T21:00:00+08:00',
  allDay: false,
  venue: 'Curate Bar',
  lat: -31.948,
  lon: 115.858,
  price: 'paid',
  url: 'https://www.eventfinda.com.au/2026/the-speakeasy-comedy-club/perth',
  source: 'eventfinda',
  credit: 'Powered by Eventfinda',
}

// A show with a session every night that week, each with the same listing link
const SHOW = 'https://www.visitperth.com/events/the-show'
const show = (day: string): Event => ({
  id: `visit-perth:the-show:${day}T19:30`,
  kind: 'event',
  name: 'The Show',
  start: `${day}T19:30:00+08:00`,
  end: `${day}T21:30:00+08:00`,
  allDay: false,
  venue: 'His Majesty’s Theatre',
  lat: -31.9535,
  lon: 115.8555,
  price: 'paid',
  url: SHOW,
  source: 'visit-perth',
  credit: 'Events from Visit Perth',
})
const [monday, tuesday, saturday] = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-12',
].map(show)

const storing = (value: string | null) => () => ({ getItem: () => value })

// What Safari does to localStorage when it blocks all cookies
const blocked = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError')
}

describe('loadSaved', () => {
  it('reads back what was saved', () => {
    const saved: Saved[] = [
      { id: kingsPark.id },
      { id: comedy.id, ends: comedy.end },
    ]
    expect(loadSaved(storing(JSON.stringify(saved)))).toEqual(saved)
  })

  it('has nothing saved the first time', () => {
    expect(loadSaved(storing(null))).toEqual([])
  })

  it('has nothing saved when the stored value is junk', () => {
    expect(loadSaved(storing('{not json'))).toEqual([])
    expect(loadSaved(storing('"way/4242"'))).toEqual([])
  })

  it('skips an entry that is not a saved pick', () => {
    const stored = JSON.stringify([{ id: kingsPark.id }, 'way/1', { id: 7 }])
    expect(loadSaved(storing(stored))).toEqual([{ id: kingsPark.id }])
  })

  it('has nothing saved when the browser blocks storage', () => {
    expect(loadSaved(blocked)).toEqual([])
  })
})

describe('storeSaved', () => {
  it('keeps the list as JSON under its own key', () => {
    const stored = new Map<string, string>()
    storeSaved(
      () => ({ setItem: (key, value) => stored.set(key, value) }),
      [{ id: kingsPark.id }],
    )
    expect(stored.get('out-and-about:saved')).toBe('[{"id":"way/4242"}]')
  })

  it('carries on when the browser blocks storage', () => {
    expect(() => storeSaved(blocked, [{ id: kingsPark.id }])).not.toThrow()
  })
})

describe('toggleSaved', () => {
  it('saves a place by its id', () => {
    expect(toggleSaved([], kingsPark)).toEqual([{ id: 'way/4242' }])
  })

  it('saves an event by its listing, with when it ends', () => {
    expect(toggleSaved([], comedy)).toEqual([
      { id: comedy.url, ends: '2026-12-11T21:00:00+08:00' },
    ])
  })

  it('takes a saved pick back off and leaves the rest', () => {
    const saved = toggleSaved(toggleSaved([], kingsPark), comedy)
    expect(toggleSaved(saved, kingsPark)).toEqual([
      { id: comedy.url, ends: comedy.end },
    ])
  })

  it("takes a show off from another of its sessions' cards", () => {
    expect(toggleSaved(toggleSaved([], monday), saturday)).toEqual([])
  })
})

describe('withListings', () => {
  it("keeps a saved show until its listing's last session ends", () => {
    const saved = withListings(toggleSaved([], monday), [
      monday,
      tuesday,
      saturday,
    ])
    expect(saved).toEqual([{ id: SHOW, ends: saturday.end }])
    expect(withoutEnded(saved, perth('2026-12-08T10:00'))).toEqual(saved)
  })

  it('moves an event saved by its session onto its listing', () => {
    const old: Saved[] = [{ id: monday.id, ends: monday.end }]
    expect(withListings(old, [tuesday, saturday])).toEqual([
      { id: SHOW, ends: saturday.end },
    ])
  })

  it('merges two sessions of one show that were saved before', () => {
    const old: Saved[] = [
      { id: kingsPark.id },
      { id: monday.id, ends: monday.end },
      { id: tuesday.id, ends: tuesday.end },
    ]
    expect(withListings(old, [monday, tuesday])).toEqual([
      { id: kingsPark.id },
      { id: SHOW, ends: tuesday.end },
    ])
  })

  it('leaves a saved event as it is when its listing is missing from the data', () => {
    const saved: Saved[] = [{ id: SHOW, ends: saturday.end }]
    expect(withListings(saved, [])).toEqual(saved)
  })

  it('never brings the end forward', () => {
    const saved: Saved[] = [{ id: SHOW, ends: saturday.end }]
    expect(withListings(saved, [monday])).toEqual(saved)
  })
})

describe('withoutEnded', () => {
  const saved: Saved[] = [
    { id: kingsPark.id },
    { id: comedy.id, ends: comedy.end },
  ]

  it('keeps an event until it ends', () => {
    expect(withoutEnded(saved, new Date('2026-12-11T20:59:00+08:00'))).toEqual(
      saved,
    )
  })

  it('drops an event once it has ended and keeps the places', () => {
    expect(withoutEnded(saved, new Date('2026-12-11T21:00:00+08:00'))).toEqual([
      { id: kingsPark.id },
    ])
  })

  it('drops an event whose stored end makes no sense', () => {
    expect(withoutEnded([{ id: comedy.id, ends: 'soon' }], new Date())).toEqual(
      [],
    )
  })
})

describe('savedPicks', () => {
  const here = { lat: -31.95, lon: 115.86 }
  // Straight north of here, since 0.009 degrees of latitude is about 1 km
  const place = (id: string, km: number): Place => ({
    ...kingsPark,
    id,
    lat: here.lat + km * 0.009,
    lon: here.lon,
  })
  const nearCafe = place('node/1', 0.4)
  const farBeach = place('way/2', 30)
  const unsaved = place('way/3', 0.1)
  const nearEvent = { ...comedy, lat: here.lat + 0.009, lon: here.lon }
  const friday = perth('2026-12-11T12:00')

  it('lists the saved places and events closest first', () => {
    const keys = new Set([farBeach.id, comedy.url ?? '', nearCafe.id])
    expect(
      savedPicks(
        keys,
        [farBeach, unsaved, nearCafe],
        [nearEvent],
        here,
        'now',
        friday,
      ),
    ).toEqual([nearCafe, nearEvent, farBeach])
  })

  it('keeps one that is out of range, since it is your list', () => {
    expect(
      savedPicks(new Set([farBeach.id]), [farBeach], [], here, 'now', friday),
    ).toEqual([farBeach])
  })

  it("leaves out a saved pick that's no longer in the data", () => {
    expect(
      savedPicks(new Set(['way/gone']), [nearCafe], [], here, 'now', friday),
    ).toEqual([])
  })

  it('shows a saved show as its next session, the day after the one that was saved', () => {
    const keys = new Set(
      withListings(toggleSaved([], monday), []).map(({ id }) => id),
    )
    expect(
      savedPicks(
        keys,
        [],
        [monday, tuesday, saturday],
        here,
        'now',
        perth('2026-12-08T10:00'),
      ),
    ).toEqual([tuesday])
  })
})

describe('timedBy', () => {
  it('times a saved place by the chosen mode inside walking range', () => {
    expect(timedBy(1.5, 'walk')).toBe('walk')
    expect(timedBy(1.5, 'drive')).toBe('drive')
  })

  it('times one past walking range by car', () => {
    expect(timedBy(30, 'walk')).toBe('drive')
  })
})

describe('describeSaved', () => {
  it('says how many are saved', () => {
    expect(describeSaved(3, 3)).toEqual({ spoken: '3 saved.' })
  })

  it('says when nothing is', () => {
    expect(describeSaved(0, 0)).toEqual({
      note: 'Nothing saved yet. Tap the heart on a card to keep it here.',
      spoken: 'Nothing saved yet.',
    })
  })

  it("says saved picks aren't in today's listings rather than that nothing's saved", () => {
    // Like a source that failed at this deploy, or events.json not loading
    expect(describeSaved(2, 0)).toEqual({
      note: "2 saved picks aren't in today's listings.",
      spoken: "2 saved picks aren't in today's listings.",
    })
    expect(describeSaved(1, 0).note).toBe(
      "1 saved pick isn't in today's listings.",
    )
  })

  it("notes the ones that aren't in today's listings under the rest", () => {
    expect(describeSaved(3, 2)).toEqual({
      note: "1 saved pick isn't in today's listings.",
      spoken: "2 saved. 1 saved pick isn't in today's listings.",
    })
  })
})

describe('isSafariTab', () => {
  it('is only Safari in a tab, not the Home Screen app or another browser', () => {
    expect(isSafariTab({ standalone: false })).toBe(true)
    expect(isSafariTab({ standalone: true })).toBe(false)
    expect(isSafariTab({})).toBe(false)
  })
})
