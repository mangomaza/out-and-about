import { describe, expect, it } from 'vitest'
import { coastNear, describeSea } from './sea.ts'
import type { CoastPoint, WeatherFile } from './weather.ts'

const sorrento: CoastPoint = {
  name: 'Sorrento',
  lat: -31.826,
  lon: 115.748,
  water: [22, 23, 23, 23, 23, 24, 25, 25],
  breeze: [13, null, 11],
}
const safetyBay: CoastPoint = {
  name: 'Safety Bay',
  lat: -32.305,
  lon: 115.715,
  water: [21, 21, 21, 21, 21, 21, 21, 21],
  breeze: [12, 12, 12],
}
// From the deploy at noon on Monday 7 Dec 2026
const file: WeatherFile = {
  fetched: '2026-12-07T04:00:00.000Z',
  start: '2026-12-07T12:00:00+08:00',
  points: [],
  coast: [sorrento, safetyBay],
}
const cottesloe = { lat: -31.994, lon: 115.751 }
const mondayMorning = new Date('2026-12-07T09:30:00+08:00')

describe('coastNear', () => {
  it('finds the beach spot nearest a beach', () => {
    expect(coastNear([sorrento, safetyBay], cottesloe)).toBe(sorrento)
    expect(coastNear([sorrento, safetyBay], { lat: -32.4, lon: 115.75 })).toBe(
      safetyBay,
    )
    expect(coastNear([], cottesloe)).toBeUndefined()
  })
})

describe('describeSea', () => {
  it('gives the water temperature and when the sea breeze comes in for Now', () => {
    expect(describeSea(file, cottesloe, 'now', mondayMorning)).toEqual({
      line: 'Water 22° · sea breeze from about 1 pm',
      spoken: 'Water 22 degrees, sea breeze from about 1 pm',
    })
  })

  it('says just the water on a day without a clear sea breeze', () => {
    const tuesday = new Date('2026-12-08T10:00:00+08:00')
    expect(describeSea(file, cottesloe, 'now', tuesday)?.line).toBe('Water 23°')
  })

  it('leaves the breeze out from 6 pm and for Tonight', () => {
    const evening = new Date('2026-12-07T18:00:00+08:00')
    expect(describeSea(file, cottesloe, 'now', evening)?.line).toBe('Water 22°')
    expect(describeSea(file, cottesloe, 'tonight', mondayMorning)?.line).toBe(
      'Water 22°',
    )
  })

  it("gives Saturday's water for the weekend, and Sunday's once it's Sunday", () => {
    expect(describeSea(file, cottesloe, 'weekend', mondayMorning)).toEqual({
      line: 'Water 24°',
      spoken: 'Water 24 degrees',
    })
    const sunday = new Date('2026-12-13T08:00:00+08:00')
    expect(describeSea(file, cottesloe, 'weekend', sunday)?.line).toBe(
      'Water 25°',
    )
  })

  it("says the breeze on its own when there's no water temperature", () => {
    const gappy: WeatherFile = {
      ...file,
      coast: [{ ...sorrento, water: [null] }],
    }
    expect(describeSea(gappy, cottesloe, 'now', mondayMorning)).toEqual({
      line: 'Sea breeze from about 1 pm',
      spoken: 'Sea breeze from about 1 pm',
    })
  })

  it("says nothing when the file has no coast or doesn't reach the day", () => {
    expect(
      describeSea(
        { ...file, coast: undefined },
        cottesloe,
        'now',
        mondayMorning,
      ),
    ).toBeUndefined()
    const nextWeek = new Date('2026-12-16T10:00:00+08:00')
    expect(describeSea(file, cottesloe, 'now', nextWeek)).toBeUndefined()
  })
})
