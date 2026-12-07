import { describe, expect, it } from 'vitest'
import {
  compactCoast,
  fetchCoast,
  seaBreezeHour,
  waterUrl,
  windUrl,
  type WindHour,
} from './sea.ts'
import type { Spot } from './open-meteo.ts'

const spots: Spot[] = [
  { name: 'Sorrento', lat: -31.826, lon: 115.748 },
  { name: 'Cottesloe', lat: -31.994, lon: 115.751 },
]

const hoursOf = (degrees: number[], kmh: number[]): WindHour[] =>
  degrees.map((direction, hour) => ({ degrees: direction, kmh: kmh[hour] }))

// Cottesloe on 7 Dec 2026 in Open-Meteo's forecast that morning: an easterly until noon, still at
// 12 noon, then the Doctor from 1 pm
const doctorDay = hoursOf(
  [
    90, 88, 82, 79, 78, 80, 84, 79, 78, 78, 75, 70, 39, 242, 246, 265, 289, 302,
    316, 318, 308, 332, 24, 351,
  ],
  [
    27, 26, 24, 24, 23, 22, 21, 23, 22, 20, 15, 12, 4, 18, 20, 11, 11, 10, 6, 4,
    6, 5, 4, 4,
  ],
)
// Cottesloe on 11 Dec, westerly from midnight to midnight
const westerlyDay = hoursOf(
  [
    274, 269, 265, 265, 269, 272, 273, 273, 272, 270, 267, 266, 266, 266, 263,
    256, 246, 239, 232, 224, 218, 216, 218, 224,
  ],
  [
    20, 18, 17, 15, 14, 13, 13, 14, 15, 15, 16, 16, 17, 17, 17, 18, 19, 19, 18,
    16, 14, 12, 9, 8,
  ],
)
const easterly: WindHour = { degrees: 80, kmh: 20 }
const southwesterly: WindHour = { degrees: 220, kmh: 20 }

describe('windUrl and waterUrl', () => {
  it('asks for every spot in one call each, hourly in Perth time', () => {
    const wind = new URL(windUrl(spots))
    expect(wind.origin + wind.pathname).toBe(
      'https://api.open-meteo.com/v1/forecast',
    )
    expect(wind.searchParams.get('latitude')).toBe('-31.826,-31.994')
    expect(wind.searchParams.get('hourly')).toBe(
      'wind_speed_10m,wind_direction_10m',
    )
    expect(wind.searchParams.get('timezone')).toBe('Australia/Perth')
    expect(wind.searchParams.get('forecast_days')).toBe('3')
    expect(wind.searchParams.get('cell_selection')).toBe('nearest')

    const water = new URL(waterUrl(spots))
    expect(water.origin + water.pathname).toBe(
      'https://marine-api.open-meteo.com/v1/marine',
    )
    expect(water.searchParams.get('longitude')).toBe('115.748,115.751')
    expect(water.searchParams.get('hourly')).toBe('sea_surface_temperature')
    expect(water.searchParams.get('forecast_days')).toBe('8')
  })
})

describe('seaBreezeHour', () => {
  it('finds the hour the wind turns onshore after a morning off the land', () => {
    expect(seaBreezeHour(doctorDay)).toBe(13)
  })

  it('says nothing for a day that is onshore from the morning', () => {
    expect(seaBreezeHour(westerlyDay)).toBeUndefined()
  })

  it('says nothing when the turn only lasts an hour or two', () => {
    const day = Array.from({ length: 24 }, (_, hour) =>
      hour === 13 || hour === 14 ? southwesterly : easterly,
    )
    expect(seaBreezeHour(day)).toBeUndefined()
  })

  it('says nothing for a still morning with no wind off the land', () => {
    const day = Array.from({ length: 24 }, (_, hour) =>
      hour < 12 ? { degrees: 230, kmh: 5 } : southwesterly,
    )
    expect(seaBreezeHour(day)).toBeUndefined()
  })

  it('says nothing when the morning has a gap', () => {
    const day = doctorDay.map((hour, index) =>
      index === 7 ? { degrees: null, kmh: null } : hour,
    )
    expect(seaBreezeHour(day)).toBeUndefined()
  })

  it('says nothing when the wind only turns in the evening', () => {
    const day = Array.from({ length: 24 }, (_, hour) =>
      hour >= 18 ? southwesterly : easterly,
    )
    expect(seaBreezeHour(day)).toBeUndefined()
  })
})

// Shaped like Open-Meteo's answers for two coordinates, starting at Perth midnight on 7 Dec
function answers(days = 4) {
  const time = Array.from({ length: days * 24 }, (_, index) => {
    const day = String(7 + Math.floor(index / 24))
    const hour = String(index % 24).padStart(2, '0')
    return `2026-12-${day.padStart(2, '0')}T${hour}:00`
  })
  const point = (hourly: Record<string, unknown>) => ({
    latitude: -32,
    longitude: 115.7,
    utc_offset_seconds: 28800,
    timezone: 'Australia/Perth',
    hourly: { time, ...hourly },
  })
  const windPoint = (day: WindHour[]) => {
    const hours = Array.from({ length: days }, () => day).flat()
    return point({
      wind_speed_10m: hours.map(({ kmh }) => kmh),
      wind_direction_10m: hours.map(({ degrees }) => degrees),
    })
  }
  // 21.6 at midnight on 7 Dec up by 0.01 each hour, so the first day averages 21.715
  const waterPoint = (gap = false) =>
    point({
      sea_surface_temperature: time.map((_, index) =>
        gap && index >= 24 && index < 48 ? null : 21.6 + index * 0.01,
      ),
    })
  return {
    wind: [windPoint(doctorDay), windPoint(westerlyDay)],
    water: [waterPoint(), waterPoint(true)],
  }
}

// What the tests change in an answer
interface Hourly {
  hourly: Record<string, unknown[]>
}

const halfPastTwo = new Date('2026-12-07T14:30:00+08:00')

describe('compactCoast', () => {
  it("gives each spot the day's average water temperature, and the breeze for the first three days", () => {
    const { wind, water } = answers()
    expect(compactCoast(wind, water, spots, halfPastTwo)).toEqual([
      {
        ...spots[0],
        water: [22, 22, 22, 22],
        breeze: [13, 13, 13],
      },
      {
        ...spots[1],
        water: [22, null, 22, 22],
        breeze: [null, null, null],
      },
    ])
  })

  it('starts from today in Perth, leaving out a day that has gone', () => {
    const { wind, water } = answers()
    const nextMorning = new Date('2026-12-08T06:00:00+08:00')
    const [sorrento] = compactCoast(wind, water, spots, nextMorning)
    expect(sorrento.water).toHaveLength(3)
    expect(sorrento.breeze).toEqual([13, 13, 13])
  })

  it('turns down an answer with a point missing', () => {
    const { wind, water } = answers()
    expect(() =>
      compactCoast(wind.slice(0, 1), water, spots, halfPastTwo),
    ).toThrow('1 points for 2 spots')
  })

  it("turns down lists that don't line up", () => {
    const { wind, water } = answers()
    const short = structuredClone(water[0]) as Hourly
    short.hourly.sea_surface_temperature.pop()
    expect(() =>
      compactCoast(wind, [short, water[1]], spots, halfPastTwo),
    ).toThrow("aren't all the same length")
  })

  it("turns down hours that don't start at midnight", () => {
    const { wind, water } = answers()
    const late = structuredClone(wind[0]) as Hourly
    late.hourly.time.shift()
    late.hourly.wind_speed_10m.shift()
    late.hourly.wind_direction_10m.shift()
    expect(() =>
      compactCoast([late, wind[1]], water, spots, halfPastTwo),
    ).toThrow("don't start at midnight")
  })
})

describe('fetchCoast', () => {
  it('asks for the wind and the sea temperature and compacts them', async () => {
    const { wind, water } = answers()
    const asked: string[] = []
    const coast = await fetchCoast(
      async (url) => {
        asked.push(url)
        return Response.json(url.includes('marine') ? water : wind)
      },
      spots,
      halfPastTwo,
    )
    expect(asked.sort()).toEqual([windUrl(spots), waterUrl(spots)].sort())
    expect(coast).toHaveLength(2)
  })

  it('fails when either call fails, so the weather goes out without the coast', async () => {
    const { wind } = answers()
    await expect(
      fetchCoast(
        async (url) =>
          url.includes('marine')
            ? new Response('Too many requests', { status: 429 })
            : Response.json(wind),
        spots,
        halfPastTwo,
      ),
    ).rejects.toThrow('Open-Meteo answered 429')
  })
})
