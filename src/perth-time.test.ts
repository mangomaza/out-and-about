import { describe, expect, it } from 'vitest'
import {
  perthMidnight,
  perthTime,
  startOfPerthDay,
  toPerthIso,
} from './perth-time.ts'

describe('perthTime', () => {
  it("reads the clock in Perth, which is already tomorrow when it's evening in UTC", () => {
    expect(perthTime(new Date('2026-12-11T23:30:00Z'))).toEqual({
      year: 2026,
      month: 12,
      day: 12,
      hour: 7,
      minute: 30,
      second: 0,
      weekday: 6,
    })
  })
})

describe('startOfPerthDay', () => {
  it("goes back to midnight in Perth, not UTC's midnight", () => {
    expect(
      startOfPerthDay(new Date('2026-12-12T07:10:00Z')).toISOString(),
    ).toBe('2026-12-11T16:00:00.000Z')
  })

  it('stays on the same day one minute before midnight', () => {
    expect(
      startOfPerthDay(new Date('2026-12-12T23:59:00+08:00')).toISOString(),
    ).toBe('2026-12-11T16:00:00.000Z')
  })
})

describe('perthMidnight', () => {
  it('gives the start of a Perth calendar day', () => {
    expect(perthMidnight(2027, 1, 1).toISOString()).toBe(
      '2026-12-31T16:00:00.000Z',
    )
  })
})

describe('toPerthIso', () => {
  it("writes the time with Perth's offset", () => {
    expect(toPerthIso(new Date('2026-12-12T11:30:00Z'))).toBe(
      '2026-12-12T19:30:00+08:00',
    )
  })
})
