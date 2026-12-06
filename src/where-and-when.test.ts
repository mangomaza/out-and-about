import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Place } from './place.ts'
import { describeWhereAndWhen } from './where-and-when.ts'

const place = (
  name: string,
  lat: number,
  lon: number,
  suburb?: string,
): Place => ({ id: name, kind: 'park', name, lat, lon, suburb })

const russellSquare = place('Russell Square', -31.9466, 115.8556, 'Northbridge')
const kingsPark = place('Kings Park', -31.9614, 115.8318, 'West Perth')
const forrestPlace = { lat: -31.9516, lon: 115.8587 }

// A Saturday evening in Perth
const saturday640pm = new Date('2026-12-12T18:40:00+08:00')

describe('describeWhereAndWhen', () => {
  it("gives the nearest place's suburb and Perth's day and time", () => {
    expect(
      describeWhereAndWhen(
        [kingsPark, russellSquare],
        forrestPlace,
        'now',
        saturday640pm,
      ),
    ).toBe('Northbridge · Sat 6:40 pm')
  })

  it('says This weekend in weekend mode', () => {
    expect(
      describeWhereAndWhen(
        [russellSquare],
        forrestPlace,
        'weekend',
        saturday640pm,
      ),
    ).toBe('Northbridge · This weekend')
  })

  it('says next weekend on a Sunday night', () => {
    expect(
      describeWhereAndWhen(
        [russellSquare],
        forrestPlace,
        'weekend',
        new Date('2026-12-13T19:00:00+08:00'),
      ),
    ).toBe('Northbridge · Next weekend')
  })

  it('skips a nearer place with no suburb', () => {
    const unnamed = place('Forrest Place', -31.9516, 115.8587)
    expect(
      describeWhereAndWhen(
        [unnamed, russellSquare],
        forrestPlace,
        'now',
        saturday640pm,
      ),
    ).toBe('Northbridge · Sat 6:40 pm')
  })

  it('names a picked suburb, even when the closest place carries the one next door', () => {
    const modus = place('Modus', -31.9274, 115.82026, 'Glendalough')
    const wembley = { lat: -31.93365, lon: 115.81481 }
    expect(describeWhereAndWhen([modus], wembley, 'now', saturday640pm)).toBe(
      'Glendalough · Sat 6:40 pm',
    )
    expect(
      describeWhereAndWhen([modus], wembley, 'now', saturday640pm, 'Wembley'),
    ).toBe('Wembley · Sat 6:40 pm')
  })

  it('gives just the time when nothing is close enough to name the suburb', () => {
    const rottnest = { lat: -32.0, lon: 115.5 }
    expect(
      describeWhereAndWhen([russellSquare], rottnest, 'now', saturday640pm),
    ).toBe('Sat 6:40 pm')
  })
})

describe('describeWhereAndWhen on a phone set to another timezone', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/New_York')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('still shows Perth time', () => {
    expect(describeWhereAndWhen([], forrestPlace, 'now', saturday640pm)).toBe(
      'Sat 6:40 pm',
    )
  })
})
