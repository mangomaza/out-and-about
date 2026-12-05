import { describe, expect, it } from 'vitest'
import type { Event } from '../src/event.ts'
import { collectEvents, upcomingEvents, type EventSource } from './events.ts'

function event(id: string, start: string, end: string): Event {
  return {
    id,
    kind: 'event',
    name: id,
    start,
    end,
    allDay: false,
    venue: 'Wellington Square',
    lat: -31.956,
    lon: 115.873,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
  }
}

const now = new Date('2026-12-06T09:00:00+08:00')

describe('upcomingEvents', () => {
  it('drops events that have ended and keeps ones that are on now', () => {
    const ended = event(
      'ended',
      '2026-12-05T10:00:00+08:00',
      '2026-12-06T08:00:00+08:00',
    )
    const onNow = event(
      'on now',
      '2026-12-06T08:00:00+08:00',
      '2026-12-06T12:00:00+08:00',
    )
    expect(upcomingEvents([ended, onNow], now).map(({ id }) => id)).toEqual([
      'on now',
    ])
  })

  it('only keeps the next 10 days', () => {
    const inNine = event(
      'nine days',
      '2026-12-15T10:00:00+08:00',
      '2026-12-15T12:00:00+08:00',
    )
    const inEleven = event(
      'eleven days',
      '2026-12-17T10:00:00+08:00',
      '2026-12-17T12:00:00+08:00',
    )
    expect(upcomingEvents([inNine, inEleven], now).map(({ id }) => id)).toEqual(
      ['nine days'],
    )
  })

  it('drops events with no position', () => {
    const nowhere = {
      ...event(
        'nowhere',
        '2026-12-06T10:00:00+08:00',
        '2026-12-06T12:00:00+08:00',
      ),
      lat: Number.NaN,
    }
    expect(upcomingEvents([nowhere], now)).toEqual([])
  })

  it('puts the soonest first', () => {
    const later = event(
      'later',
      '2026-12-08T10:00:00+08:00',
      '2026-12-08T12:00:00+08:00',
    )
    const sooner = event(
      'sooner',
      '2026-12-07T10:00:00+08:00',
      '2026-12-07T12:00:00+08:00',
    )
    expect(upcomingEvents([later, sooner], now).map(({ id }) => id)).toEqual([
      'sooner',
      'later',
    ])
  })
})

describe('collectEvents', () => {
  const working: EventSource = {
    name: 'Working',
    fetchEvents: async () => [
      event('market', '2026-12-06T10:00:00+08:00', '2026-12-06T14:00:00+08:00'),
    ],
  }
  const broken: EventSource = {
    name: 'Broken',
    fetchEvents: () => Promise.reject(new Error('answered 503 Unavailable')),
  }

  it("keeps the other sources' events when one fails, and says which", async () => {
    const result = await collectEvents([broken, working], fetch, now)
    expect(result.events.map(({ id }) => id)).toEqual(['market'])
    expect(result.failures).toEqual([
      { source: 'Broken', reason: 'answered 503 Unavailable' },
    ])
  })

  it('gives an empty list when every source fails', async () => {
    const result = await collectEvents([broken], fetch, now)
    expect(result.events).toEqual([])
    expect(result.failures).toHaveLength(1)
  })
})
