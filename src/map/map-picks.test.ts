import { describe, expect, it } from 'vitest'
import type { DealFrom } from '../deal.ts'
import type { Place } from '../place.ts'
import { sunTimes } from '../sun.ts'
import type { Choices } from '../widen.ts'
import { mapPicks } from './map-picks.ts'

const here = { lat: -31.95, lon: 115.86 }
const now = new Date('2026-12-09T17:30:00+08:00')
const park: Place = { id: 'park', name: 'Park', kind: 'park', ...here }
const cafe: Place = { ...park, id: 'cafe', name: 'Cafe', kind: 'cafe' }
const farAway = { ...park, id: 'far', lon: 116 }
const data: DealFrom = {
  places: [park, cafe, farAway],
  events: [],
  here,
  now,
  sun: sunTimes(now, here),
  forecast: undefined,
}
const choices: Choices = {
  mode: 'walk',
  when: 'now',
  freeOnly: false,
  mood: 'fresh air',
  withKids: false,
}
const savedIds = new Set([farAway.id])

describe('picks on the map', () => {
  it('uses the deck filters on Picks and the phone Map tab', () => {
    expect(mapPicks('picks', choices, data, savedIds, [cafe])).toEqual([park])
  })

  it('shows saved picks outside the deck range on Saved', () => {
    expect(mapPicks('saved', choices, data, savedIds, [cafe])).toEqual([
      farAway,
    ])
  })

  it('shows the shared list in its given order', () => {
    expect(mapPicks('shared', choices, data, savedIds, [cafe, park])).toEqual([
      cafe,
      park,
    ])
  })

  it('keeps an empty shared list empty', () => {
    expect(mapPicks('shared', choices, data, savedIds, [])).toEqual([])
  })
})
