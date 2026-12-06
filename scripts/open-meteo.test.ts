import { describe, expect, it } from 'vitest'
import {
  compactForecast,
  fetchForecast,
  forecastUrl,
  type Spot,
} from './open-meteo.ts'

const spots: Spot[] = [
  { name: 'Perth CBD', lat: -31.9523, lon: 115.8613 },
  { name: 'Fremantle', lat: -32.0569, lon: 115.7439 },
]

// Shaped like Open-Meteo's answer to two coordinates in one call, cut down to six hours. Each point
// comes back snapped to the model's grid, a few km from where it was asked for.
function answer(overrides: { cbdTemperatures?: (number | null)[] } = {}) {
  const time = [
    '2026-12-11T00:00',
    '2026-12-11T01:00',
    '2026-12-11T02:00',
    '2026-12-11T03:00',
    '2026-12-11T04:00',
    '2026-12-11T05:00',
  ]
  const point = (
    latitude: number,
    longitude: number,
    temperature_2m: (number | null)[],
  ) => ({
    latitude,
    longitude,
    generationtime_ms: 0.15,
    utc_offset_seconds: 28800,
    timezone: 'Australia/Perth',
    timezone_abbreviation: 'GMT+8',
    elevation: 23,
    hourly_units: {
      time: 'iso8601',
      temperature_2m: '°C',
      precipitation_probability: '%',
      weather_code: 'wmo code',
    },
    hourly: {
      time,
      temperature_2m,
      precipitation_probability: [0, 0, 5, 40, 60, 75],
      weather_code: [0, 1, 2, 3, 61, 80],
    },
  })
  return [
    point(
      -31.95079,
      115.807236,
      overrides.cbdTemperatures ?? [18.9, 18.6, 17.7, 17.5, 17.2, 16.8],
    ),
    point(-32.09139, 115.760864, [18.8, 18.7, 17.8, 17.0, 16.3, 16.3]),
  ]
}

// Half past two in the morning in Perth, so midnight and one o'clock have gone
const halfPastTwo = new Date('2026-12-11T02:30:00+08:00')

describe('forecastUrl', () => {
  it('asks for every spot in one call, hourly in Perth time, for 8 days', () => {
    const url = new URL(forecastUrl(spots))
    expect(url.origin + url.pathname).toBe(
      'https://api.open-meteo.com/v1/forecast',
    )
    expect(url.searchParams.get('latitude')).toBe('-31.9523,-32.0569')
    expect(url.searchParams.get('longitude')).toBe('115.8613,115.7439')
    expect(url.searchParams.get('hourly')).toBe(
      'temperature_2m,precipitation_probability,weather_code',
    )
    expect(url.searchParams.get('timezone')).toBe('Australia/Perth')
    expect(url.searchParams.get('forecast_days')).toBe('8')
  })
})

describe('compactForecast', () => {
  it('keeps the hours from the one it is now, starting in Perth time', () => {
    const file = compactForecast(answer(), spots, halfPastTwo)
    expect(file.start).toBe('2026-12-11T02:00:00+08:00')
    expect(file.fetched).toBe('2026-12-10T18:30:00.000Z')
    expect(file.points[0].rainChance).toEqual([5, 40, 60, 75])
    expect(file.points[0].code).toEqual([2, 3, 61, 80])
  })

  it('rounds the temperatures to whole degrees', () => {
    const file = compactForecast(answer(), spots, halfPastTwo)
    expect(file.points[0].temperature).toEqual([18, 18, 17, 17])
    expect(file.points[1].temperature).toEqual([18, 17, 16, 16])
  })

  it('names each point after the spot it asked for, not the grid cell it got', () => {
    const file = compactForecast(answer(), spots, halfPastTwo)
    expect(file.points.map(({ name, lat, lon }) => [name, lat, lon])).toEqual([
      ['Perth CBD', -31.9523, 115.8613],
      ['Fremantle', -32.0569, 115.7439],
    ])
  })

  it('keeps a gap in the forecast as a gap', () => {
    const gappy = answer({ cbdTemperatures: [19, 19, 18, null, 17, 17] })
    expect(
      compactForecast(gappy, spots, halfPastTwo).points[0].temperature,
    ).toEqual([18, null, 17, 17])
  })

  it('keeps every hour when it was fetched before the first', () => {
    const lateEvening = new Date('2026-12-10T23:30:00+08:00')
    const file = compactForecast(answer(), spots, lateEvening)
    expect(file.start).toBe('2026-12-11T00:00:00+08:00')
    expect(file.points[0].code).toHaveLength(6)
  })

  it('turns down an answer with a point missing', () => {
    expect(() =>
      compactForecast(answer().slice(0, 1), spots, halfPastTwo),
    ).toThrow('Open-Meteo sent 1 points for 2 spots')
  })

  it("turns down a list that isn't numbers", () => {
    const broken = answer()
    broken[1].hourly.weather_code = ['clear'] as unknown as number[]
    expect(() => compactForecast(broken, spots, halfPastTwo)).toThrow(
      "Open-Meteo's weather_code isn't a list of numbers",
    )
  })

  it("turns down lists that don't line up", () => {
    const short = answer({ cbdTemperatures: [19, 19, 18] })
    expect(() => compactForecast(short, spots, halfPastTwo)).toThrow(
      "Open-Meteo's lists aren't all the same length",
    )
  })

  it('turns down points that cover different hours', () => {
    const shifted = answer()
    shifted[1].hourly.time = shifted[1].hourly.time.map((time) =>
      time.replace('2026-12-11', '2026-12-12'),
    )
    expect(() => compactForecast(shifted, spots, halfPastTwo)).toThrow(
      "Open-Meteo's points cover different hours",
    )
  })
})

describe('fetchForecast', () => {
  it('asks Open-Meteo once and compacts what it sends', async () => {
    const asked: string[] = []
    const file = await fetchForecast(
      async (url) => {
        asked.push(url)
        return Response.json(answer())
      },
      spots,
      halfPastTwo,
    )
    expect(asked).toEqual([forecastUrl(spots)])
    expect(file.points).toHaveLength(2)
  })

  it('fails when Open-Meteo answers with an error, so the deploy goes out without the weather', async () => {
    await expect(
      fetchForecast(
        async () => new Response('Too many requests', { status: 429 }),
        spots,
        halfPastTwo,
      ),
    ).rejects.toThrow('Open-Meteo answered 429')
  })

  it("gives up when Open-Meteo doesn't answer in time", async () => {
    // Like fetch, it only stops when the signal says so
    const silent = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        )
      })
    await expect(
      fetchForecast(silent, spots, halfPastTwo, 10),
    ).rejects.toThrow()
  })
})
