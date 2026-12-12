import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import { isNeverOpen, placesWithHours, weeklyHours } from './opening-hours.ts'

// Local dates, the same as the build, which runs on Perth time
const monday = new Date(2026, 11, 7)
const thursday = new Date(2026, 11, 10)

describe('weeklyHours', () => {
  it('reads weekday hours, Monday first', () => {
    const sevenToThree = [[420, 900]]
    expect(weeklyHours('Mo-Fr 07:00-15:00', monday)).toEqual([
      sevenToThree,
      sevenToThree,
      sevenToThree,
      sevenToThree,
      sevenToThree,
      [],
      [],
    ])
  })

  it('comes out the same whichever day the week starts on', () => {
    expect(weeklyHours('Mo-Fr 07:00-15:00; Sa 08:00-12:00', thursday)).toEqual(
      weeklyHours('Mo-Fr 07:00-15:00; Sa 08:00-12:00', monday),
    )
  })

  it('keeps an evening that runs past midnight on the day it started', () => {
    expect(weeklyHours('Fr-Sa 17:00-02:00', monday)).toEqual([
      [],
      [],
      [],
      [],
      [[1020, 1560]],
      [[1020, 1560]],
      [],
    ])
  })

  it('joins a Sunday night up with its Monday morning', () => {
    expect(weeklyHours('Su 20:00-02:00', monday)).toEqual([
      [],
      [],
      [],
      [],
      [],
      [],
      [[1200, 1560]],
    ])
  })

  it('has a 24 hour place open all day every day', () => {
    expect(weeklyHours('24/7', thursday)).toEqual(
      Array.from({ length: 7 }, () => [[0, 1440]]),
    )
  })

  it('splits a day with a break in it', () => {
    expect(weeklyHours('Tu-Su 11:30-14:30,16:30-20:30', monday)?.[1]).toEqual([
      [690, 870],
      [990, 1230],
    ])
  })

  it('leaves out a time with no closing time', () => {
    expect(weeklyHours('Mo-Su 11:00+', monday)).toEqual(
      Array.from({ length: 7 }, () => []),
    )
  })

  it('keeps the known part of an open end', () => {
    expect(weeklyHours('Mo-Su 16:00-21:00+', monday)?.[0]).toEqual([
      [960, 1260],
    ])
  })

  it('shuts on the public holidays in the week it is built for', () => {
    // Christmas is the Friday and Boxing Day the Saturday
    const week = weeklyHours(
      'Mo-Su 07:00-15:00; PH off',
      new Date(2026, 11, 21),
    )
    expect(week?.[4]).toEqual([])
    expect(week?.[5]).toEqual([])
    expect(week?.[6]).toEqual([[420, 900]])
  })

  it('takes the season the week is in', () => {
    const summerAndWinter =
      'Dec-Feb Mo-Su 06:00-20:00; Mar-Nov Mo-Su 07:00-17:00'
    expect(weeklyHours(summerAndWinter, monday)?.[0]).toEqual([[360, 1200]])
    expect(weeklyHours(summerAndWinter, new Date(2027, 5, 7))?.[0]).toEqual([
      [420, 1020],
    ])
  })

  it('gives nothing for hours it cannot read', () => {
    expect(weeklyHours('ask at the bar', monday)).toBeUndefined()
  })
})

describe('isNeverOpen', () => {
  it('spots hours that are shut all week', () => {
    expect(isNeverOpen(weeklyHours('off', monday) ?? [])).toBe(true)
    expect(isNeverOpen(weeklyHours('Sa 08:00-12:00', monday) ?? [])).toBe(false)
  })
})

describe('placesWithHours', () => {
  const place = (kind: Place['kind'], openingHours: string): Place => ({
    id: `${kind}/1`,
    kind,
    name: '208A QuARTer Gallery',
    lat: -32.02,
    lon: 115.88,
    openingHours,
  })

  it("leaves out a café or gallery tagged open around the clock, since in Perth it's a tagging slip", () => {
    expect(placesWithHours([place('gallery', '24/7')], monday)).toEqual([])
    expect(
      placesWithHours([place('cafe', 'Mo-Su 00:00-24:00')], monday),
    ).toEqual([])
  })

  it('keeps one open late every night', () => {
    expect(
      placesWithHours([place('bar', 'Mo-Su 12:00-02:00')], monday),
    ).toHaveLength(1)
  })
})

it('keeps a café with no hours as it is but drops one shut all week', () => {
  const cafe: Place = {
    id: 'node/1',
    kind: 'cafe',
    name: 'Corner',
    lat: -31.9,
    lon: 115.8,
  }
  expect(
    placesWithHours(
      [cafe, { ...cafe, id: 'node/2', openingHours: 'off' }],
      monday,
    ),
  ).toStrictEqual([cafe])
})
