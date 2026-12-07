import { describe, expect, it } from 'vitest'
import type { Event, EventType } from './event.ts'
import type { Place } from './place.ts'
import { sceneFor } from './scene-for.ts'

const event = (type?: EventType): Event => ({
  id: 'luna-outdoor:1',
  kind: 'event',
  name: 'A night out',
  ...(type && { type }),
  start: '2026-12-07T20:00:00+08:00',
  end: '2026-12-07T22:00:00+08:00',
  allDay: false,
  venue: 'Luna Outdoor',
  lat: -31.936,
  lon: 115.838,
  price: 'paid',
  url: 'https://example.com/',
  source: 'luna-outdoor',
  credit: 'Sessions from Luna Palace Cinemas',
})

describe('sceneFor', () => {
  it('draws a film, a gig, a market and an exhibition as what they are', () => {
    expect(sceneFor(event('film'))).toBe('film')
    expect(sceneFor(event('live music'))).toBe('music')
    expect(sceneFor(event('market'))).toBe('market')
    expect(sceneFor(event('exhibition'))).toBe('gallery')
  })

  it('draws a quiz night as the pub it is usually at', () => {
    expect(sceneFor(event('quiz'))).toBe('bar')
  })

  it("draws any other event, or one whose type isn't known, as the general event scene", () => {
    expect(sceneFor(event('comedy'))).toBe('event')
    expect(sceneFor(event())).toBe('event')
  })

  it('draws a place as its own kind', () => {
    expect(sceneFor({ kind: 'beach' } as Place)).toBe('beach')
  })
})
