import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sunTimes } from './sun.ts'

const perthCbd = { lat: -31.95, lon: 115.86 }
const twoRocks = { lat: -31.49553, lon: 115.58681 }
const singleton = { lat: -32.44785, lon: 115.75457 }

const perth = (dateAndTime: string) => new Date(`${dateAndTime}+08:00`)

const minutesApart = (a: Date, b: Date) =>
  Math.abs(a.getTime() - b.getTime()) / 60_000

// From the Python astral library (3.2), astral.sun.sun() at sea level with tzinfo Australia/Perth,
// run with `uv run --with astral` on 6 Dec 2026. Two Rocks and Singleton are their OpenStreetMap
// town and suburb points.
const astral = [
  { spot: perthCbd, day: '2026-03-21', rise: '06:20:27', set: '18:26:37' },
  { spot: perthCbd, day: '2026-06-21', rise: '07:16:48', set: '17:19:48' },
  { spot: perthCbd, day: '2026-09-23', rise: '06:05:30', set: '18:13:05' },
  { spot: perthCbd, day: '2026-12-06', rise: '05:03:25', set: '19:11:41' },
  { spot: perthCbd, day: '2026-12-21', rise: '05:07:22', set: '19:21:35' },
  { spot: twoRocks, day: '2026-12-06', rise: '05:05:37', set: '19:11:41' },
  { spot: singleton, day: '2026-12-06', rise: '05:02:37', set: '19:13:20' },
]

describe('sunTimes', () => {
  it('agrees with astral within 2 minutes across the year and the metro area', () => {
    for (const { spot, day, rise, set } of astral) {
      const { sunrise, sunset } = sunTimes(perth(`${day}T12:00`), spot)
      expect(minutesApart(sunrise, perth(`${day}T${rise}`))).toBeLessThan(2)
      expect(minutesApart(sunset, perth(`${day}T${set}`))).toBeLessThan(2)
    }
  })

  it('gives the same day whether it is asked just after midnight or just before', () => {
    expect(sunTimes(perth('2026-12-06T00:05'), perthCbd)).toEqual(
      sunTimes(perth('2026-12-06T23:55'), perthCbd),
    )
  })
})

describe('sunTimes on a phone set to another timezone', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/London')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("still works out Perth's day", () => {
    // 1 am on 7 Dec in Perth is still 6 Dec in London
    const { sunrise } = sunTimes(perth('2026-12-07T01:00'), perthCbd)
    expect(minutesApart(sunrise, perth('2026-12-07T05:03'))).toBeLessThan(2)
  })
})
