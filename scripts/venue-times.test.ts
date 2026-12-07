import { describe, expect, it } from 'vitest'
import { clockTimes, daysIn, perthAt } from './venue-times.ts'

describe('clockTimes', () => {
  it('reads the ways the venues write a time, in order', () => {
    expect(clockTimes('Friday 11 December, 6:45pm')).toEqual([18 * 60 + 45])
    expect(clockTimes('11.00am, 2.30pm, & 7.00pm')).toEqual([
      11 * 60,
      14 * 60 + 30,
      19 * 60,
    ])
    expect(clockTimes('Saturday 12 December, 10am')).toEqual([10 * 60])
    expect(clockTimes('9:30am – 1:30pm')).toEqual([9 * 60 + 30, 13 * 60 + 30])
  })

  it('counts 12 pm as midday and 12 am as midnight', () => {
    expect(clockTimes('12:15pm')).toEqual([12 * 60 + 15])
    expect(clockTimes('12am')).toEqual([0])
  })

  it('finds nothing in words with no time', () => {
    expect(clockTimes('First show')).toEqual([])
    expect(clockTimes('Every Saturday in January')).toEqual([])
  })
})

describe('perthAt', () => {
  it("puts a clock time on Perth's day", () => {
    expect(perthAt('2026-12-11', 18 * 60 + 45).toISOString()).toBe(
      '2026-12-11T10:45:00.000Z',
    )
  })
})

describe('daysIn', () => {
  const today = '2026-12-07'

  it('reads a list of days with runs in it', () => {
    expect(daysIn('12, 13, 18 - 24 December', today)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ])
    expect(daysIn('18, 19, 22 & 23 December', today)).toEqual([
      '2026-12-18',
      '2026-12-19',
      '2026-12-22',
      '2026-12-23',
    ])
  })

  it('takes the year when it says one, and skips the weekdays', () => {
    expect(daysIn('Thursday 31 December 2026', today)).toEqual(['2026-12-31'])
    expect(daysIn('Saturday 12 – Sunday 13 December 2026', today)).toEqual([
      '2026-12-12',
      '2026-12-13',
    ])
  })

  it("puts a day with no year in the coming year once this year's has gone", () => {
    expect(daysIn('Friday 8 January', today)).toEqual(['2027-01-08'])
    expect(daysIn('Saturday 12 December', today)).toEqual(['2026-12-12'])
  })

  it('reads a weekday every week of a month', () => {
    expect(daysIn('Every Saturday in January', today)).toEqual([
      '2027-01-02',
      '2027-01-09',
      '2027-01-16',
      '2027-01-23',
      '2027-01-30',
    ])
  })

  it('finds no days in words without any', () => {
    expect(daysIn('', today)).toEqual([])
    expect(daysIn('First show', today)).toEqual([])
  })
})
