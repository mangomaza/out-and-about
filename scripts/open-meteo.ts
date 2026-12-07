import { toPerthIso } from '../src/perth-time.ts'
import type { ForecastPoint, WeatherFile } from '../src/weather.ts'
import type { Fetcher } from './events.ts'

export interface Spot {
  name: string
  lat: number
  lon: number
}

// Spread across the metro, so half the places are within 7 km of one and nine in ten within 18 km.
// Open-Meteo snaps each one to its model's grid, which can be a few km off, but the phone measures
// to these.
export const SPOTS: Spot[] = [
  { name: 'Joondalup', lat: -31.7448, lon: 115.7661 },
  { name: 'Perth CBD', lat: -31.9523, lon: 115.8613 },
  { name: 'Fremantle', lat: -32.0569, lon: 115.7439 },
  { name: 'Rockingham', lat: -32.2769, lon: 115.7298 },
  { name: 'Kalamunda', lat: -31.9757, lon: 116.0573 },
]

// Today and the next seven, so from a Sunday evening the next weekend's Sunday is still in it
export const FORECAST_DAYS = 8

// Long enough for a slow answer, short enough that the deploy doesn't sit waiting on it
export const TIMEOUT_MS = 20_000

const HOUR_MS = 60 * 60 * 1000

// Every spot in the one call, which Open-Meteo answers with a list in the same order
export function forecastUrl(spots: Spot[]): string {
  const query = new URLSearchParams({
    latitude: spots.map(({ lat }) => lat).join(','),
    longitude: spots.map(({ lon }) => lon).join(','),
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    timezone: 'Australia/Perth',
    forecast_days: String(FORECAST_DAYS),
  })
  return `https://api.open-meteo.com/v1/forecast?${query}`
}

interface Hourly {
  time: string[]
  temperature: (number | null)[]
  rainChance: (number | null)[]
  code: (number | null)[]
}

export function numbers(value: unknown, name: string): (number | null)[] {
  if (
    !Array.isArray(value) ||
    !value.every((item) => item === null || typeof item === 'number')
  ) {
    throw new Error(`Open-Meteo's ${name} isn't a list of numbers`)
  }
  return value
}

export function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined
}

// Times come in Perth's local time without an offset, like 2026-12-11T18:00, plus the offset in
// seconds, so the first hour's real time is that read as UTC and moved back by the offset
export function firstHour(point: unknown, time: string[]): number {
  const offset = field(point, 'utc_offset_seconds')
  const first = Date.parse(`${time[0]}Z`)
  if (typeof offset !== 'number' || Number.isNaN(first)) {
    throw new Error("Open-Meteo's times don't read")
  }
  return first - offset * 1000
}

function hourlyOf(point: unknown): Hourly {
  const hourly = field(point, 'hourly')
  const time = field(hourly, 'time')
  if (
    !Array.isArray(time) ||
    time.length === 0 ||
    !time.every((item) => typeof item === 'string')
  ) {
    throw new Error("Open-Meteo's answer has no hours")
  }
  const lists = {
    time,
    temperature: numbers(field(hourly, 'temperature_2m'), 'temperature_2m'),
    rainChance: numbers(
      field(hourly, 'precipitation_probability'),
      'precipitation_probability',
    ),
    code: numbers(field(hourly, 'weather_code'), 'weather_code'),
  }
  if (
    [lists.temperature, lists.rainChance, lists.code].some(
      (list) => list.length !== time.length,
    )
  ) {
    throw new Error("Open-Meteo's lists aren't all the same length")
  }
  return lists
}

const wholeDegrees = (value: number | null) =>
  value === null ? null : Math.round(value)

// Only what the phone needs, from the hour it is now on: the spot's own name and position, whole
// degrees, the chance of rain and the WMO code, an hour to an item. An hour that's already gone is no
// use to anyone, and a decimal place on the temperature never shows.
export function compactForecast(
  body: unknown,
  spots: Spot[],
  now: Date,
): WeatherFile {
  if (!Array.isArray(body) || body.length !== spots.length) {
    throw new Error(
      `Open-Meteo sent ${Array.isArray(body) ? body.length : 'no list of'} points for ${spots.length} spots`,
    )
  }
  const hourlies = body.map(hourlyOf)
  const starts = body.map((point, index) =>
    firstHour(point, hourlies[index].time),
  )
  const sameHours = hourlies.every(
    ({ time }, index) =>
      starts[index] === starts[0] && time.length === hourlies[0].time.length,
  )
  if (!sameHours) throw new Error("Open-Meteo's points cover different hours")

  const gone = Math.floor((now.getTime() - starts[0]) / HOUR_MS)
  const skip = Math.min(Math.max(gone, 0), hourlies[0].time.length)
  const points: ForecastPoint[] = spots.map((spot, index) => ({
    ...spot,
    temperature: hourlies[index].temperature.slice(skip).map(wholeDegrees),
    rainChance: hourlies[index].rainChance.slice(skip),
    code: hourlies[index].code.slice(skip),
  }))
  return {
    fetched: now.toISOString(),
    start: toPerthIso(new Date(starts[0] + skip * HOUR_MS)),
    points,
  }
}

// A failed or slow answer rejects, and fetch-weather.ts ships the site without the weather
export async function fetchForecast(
  fetcher: Fetcher,
  spots: Spot[],
  now: Date,
  timeoutMs = TIMEOUT_MS,
): Promise<WeatherFile> {
  const response = await fetcher(forecastUrl(spots), {
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`)
  return compactForecast(await response.json(), spots, now)
}
