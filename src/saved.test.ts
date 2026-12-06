import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import {
  describeSaved,
  loadSaved,
  savedPicks,
  storeSaved,
  timedBy,
  toggleSaved,
  withoutEnded,
  type Saved,
} from './saved.ts'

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
  source: 'eventfinda',
  credit: 'Powered by Eventfinda',
}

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

  it('saves an event with when it ends', () => {
    expect(toggleSaved([], comedy)).toEqual([
      { id: comedy.id, ends: '2026-12-11T21:00:00+08:00' },
    ])
  })

  it('takes a saved pick back off and leaves the rest', () => {
    const saved = toggleSaved(toggleSaved([], kingsPark), comedy)
    expect(toggleSaved(saved, kingsPark)).toEqual([
      { id: comedy.id, ends: comedy.end },
    ])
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

  it('lists the saved places and events closest first', () => {
    const ids = new Set([farBeach.id, nearEvent.id, nearCafe.id])
    expect(
      savedPicks(ids, [farBeach, unsaved, nearCafe], [nearEvent], here),
    ).toEqual([nearCafe, nearEvent, farBeach])
  })

  it('keeps one that is out of range, since it is your list', () => {
    expect(savedPicks(new Set([farBeach.id]), [farBeach], [], here)).toEqual([
      farBeach,
    ])
  })

  it("leaves out a saved pick that's no longer in the data", () => {
    expect(savedPicks(new Set(['way/gone']), [nearCafe], [], here)).toEqual([])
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
    expect(describeSaved(3)).toBe('3 saved.')
  })

  it('says when nothing is', () => {
    expect(describeSaved(0)).toBe('Nothing saved yet.')
  })
})
