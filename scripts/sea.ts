import { DAY_MS, startOfPerthDay } from '../src/perth-time.ts'
import type { CoastPoint } from '../src/weather.ts'
import type { Fetcher } from './events.ts'
import {
  FORECAST_DAYS,
  TIMEOUT_MS,
  field,
  firstHour,
  numbers,
  type Spot,
} from './open-meteo.ts'

// Down the coast from Yanchep to Safety Bay, so no beach on the sea is more than about 17 km from
// one (ADR-028)
export const COAST: Spot[] = [
  { name: 'Yanchep', lat: -31.548, lon: 115.63 },
  { name: 'Sorrento', lat: -31.826, lon: 115.748 },
  { name: 'Cottesloe', lat: -31.994, lon: 115.751 },
  { name: 'Safety Bay', lat: -32.305, lon: 115.715 },
]

// Today and the next two. Further out, the hour the wind turns is too much of a guess to put a time
// on, while the sea's temperature hardly moves from one day to the next.
export const BREEZE_DAYS = 3

// From the south-south-west round to the north-west, so off the sea onto a coast that faces west
const ONSHORE_FROM_DEGREES = 190
const ONSHORE_TO_DEGREES = 320
// From the north-north-east round to the south, so off the land or along the coast
const OFFSHORE_FROM_DEGREES = 20
const OFFSHORE_TO_DEGREES = 180
// Enough to feel on the beach. Cottesloe's Doctor on 7 Dec 2026 dropped to 11 km/h by 3 pm.
const BREEZE_KMH = 10
// The Doctor only counts as coming in when the early morning wind was off the land. A day that
// starts onshore is a southwesterly or a front, and there's no change to time.
const MORNING_HOURS = [6, 7, 8]
const TURNS_FROM_HOUR = 9
const TURNS_UNTIL_HOUR = 17
// So a gust or one odd hour doesn't count
const HOLDS_HOURS = 3

const HOURS_PER_DAY = 24

const coastQuery = (spots: Spot[]) => ({
  latitude: spots.map(({ lat }) => lat).join(','),
  longitude: spots.map(({ lon }) => lon).join(','),
  timezone: 'Australia/Perth',
})

// The land cell nearest each beach. Open-Meteo's usual pick is the land cell whose height suits the
// spot best, which put Cottesloe's wind 6 km inland, past where the sea breeze arrives first.
export function windUrl(spots: Spot[]): string {
  const query = new URLSearchParams({
    ...coastQuery(spots),
    hourly: 'wind_speed_10m,wind_direction_10m',
    forecast_days: String(BREEZE_DAYS),
    cell_selection: 'nearest',
  })
  return `https://api.open-meteo.com/v1/forecast?${query}`
}

// The marine API picks the nearest cell that's sea, which on its 8 km grid is a few km out
export function waterUrl(spots: Spot[]): string {
  const query = new URLSearchParams({
    ...coastQuery(spots),
    hourly: 'sea_surface_temperature',
    forecast_days: String(FORECAST_DAYS),
  })
  return `https://marine-api.open-meteo.com/v1/marine?${query}`
}

export interface WindHour {
  kmh: number | null
  degrees: number | null
}

const isOnshore = ({ kmh, degrees }: WindHour) =>
  kmh !== null &&
  degrees !== null &&
  kmh >= BREEZE_KMH &&
  degrees >= ONSHORE_FROM_DEGREES &&
  degrees <= ONSHORE_TO_DEGREES

const isOffshore = ({ degrees }: WindHour) =>
  degrees !== null &&
  degrees >= OFFSHORE_FROM_DEGREES &&
  degrees <= OFFSHORE_TO_DEGREES

// The hour of the day the sea breeze comes in, or nothing when the day doesn't have a clear one: the
// morning wind wasn't off the land, was already onshore or has a gap, or the wind never turns and
// stays turned. A day's hours are in Perth time from midnight.
export function seaBreezeHour(day: WindHour[]): number | undefined {
  const morning = MORNING_HOURS.map((hour) => day[hour])
  if (
    morning.some((hour) => !hour || hour.kmh === null || isOnshore(hour)) ||
    !morning.some(isOffshore)
  ) {
    return undefined
  }
  for (let hour = TURNS_FROM_HOUR; hour <= TURNS_UNTIL_HOUR; hour++) {
    const held = day.slice(hour, hour + HOLDS_HOURS)
    if (held.length === HOLDS_HOURS && held.every(isOnshore)) return hour
  }
  return undefined
}

const average = (values: (number | null)[]) => {
  const known = values.filter((value) => value !== null)
  return known.length === 0
    ? null
    : Math.round(
        known.reduce((total, value) => total + value, 0) / known.length,
      )
}

interface Days<Item> {
  // Perth midnight at the start of the first one
  from: number
  days: Item[][]
}

// Open-Meteo's hours in whole Perth days from midnight, with the days before `now` left out
function byDay<Item>(
  point: unknown,
  time: string[],
  items: Item[],
  now: Date,
): Days<Item> {
  const first = firstHour(point, time)
  if (first !== startOfPerthDay(new Date(first)).getTime()) {
    throw new Error("Open-Meteo's hours don't start at midnight")
  }
  const today = startOfPerthDay(now).getTime()
  const skip = Math.max(Math.round((today - first) / DAY_MS), 0)
  const days: Item[][] = []
  for (let start = 0; start < items.length; start += HOURS_PER_DAY) {
    days.push(items.slice(start, start + HOURS_PER_DAY))
  }
  return { from: first + skip * DAY_MS, days: days.slice(skip) }
}

function timesOf(point: unknown): string[] {
  const time = field(field(point, 'hourly'), 'time')
  if (
    !Array.isArray(time) ||
    time.length === 0 ||
    !time.every((item) => typeof item === 'string')
  ) {
    throw new Error("Open-Meteo's answer has no hours")
  }
  return time
}

function sameLength(lists: unknown[][], time: string[]) {
  if (lists.some((list) => list.length !== time.length)) {
    throw new Error("Open-Meteo's lists aren't all the same length")
  }
}

function pointsOf(body: unknown, spots: Spot[], what: string): unknown[] {
  if (!Array.isArray(body) || body.length !== spots.length) {
    throw new Error(
      `Open-Meteo's ${what} came back with ${Array.isArray(body) ? body.length : 'no list of'} points for ${spots.length} spots`,
    )
  }
  return body
}

// Each beach spot's water temperature, as the day's average in whole degrees, and the hour the sea
// breeze comes in for the first BREEZE_DAYS days, a day to an item from today in Perth
export function compactCoast(
  windBody: unknown,
  waterBody: unknown,
  spots: Spot[],
  now: Date,
): CoastPoint[] {
  const winds = pointsOf(windBody, spots, 'wind')
  const waters = pointsOf(waterBody, spots, 'sea temperature')
  return spots.map((spot, index) => {
    const windTime = timesOf(winds[index])
    const kmh = numbers(
      field(field(winds[index], 'hourly'), 'wind_speed_10m'),
      'wind_speed_10m',
    )
    const degrees = numbers(
      field(field(winds[index], 'hourly'), 'wind_direction_10m'),
      'wind_direction_10m',
    )
    sameLength([kmh, degrees], windTime)
    const waterTime = timesOf(waters[index])
    const temperature = numbers(
      field(field(waters[index], 'hourly'), 'sea_surface_temperature'),
      'sea_surface_temperature',
    )
    sameLength([temperature], waterTime)

    const wind = byDay(
      winds[index],
      windTime,
      kmh.map((speed, hour) => ({ kmh: speed, degrees: degrees[hour] })),
      now,
    )
    const water = byDay(waters[index], waterTime, temperature, now)
    if (wind.from !== water.from) {
      throw new Error(
        "Open-Meteo's wind and sea temperature start on different days",
      )
    }
    return {
      ...spot,
      water: water.days.map(average),
      breeze: wind.days
        .slice(0, BREEZE_DAYS)
        .map((day) => seaBreezeHour(day) ?? null),
    }
  })
}

// Both calls or neither, and fetch-weather.ts ships the weather without the coast when it fails
export async function fetchCoast(
  fetcher: Fetcher,
  spots: Spot[],
  now: Date,
  timeoutMs = TIMEOUT_MS,
): Promise<CoastPoint[]> {
  const [windBody, waterBody] = await Promise.all(
    [windUrl(spots), waterUrl(spots)].map(async (url) => {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok)
        throw new Error(`Open-Meteo answered ${response.status}`)
      return response.json()
    }),
  )
  return compactCoast(windBody, waterBody, spots, now)
}
