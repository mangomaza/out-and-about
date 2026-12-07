import { distanceKm, type LatLon } from './distance.ts'
import { thisWeekend, tonight } from './event-filters.ts'
import { addDays, perthTime, WEEKDAYS } from './perth-time.ts'
import type { When } from './switches.ts'

// One of the five spots across the metro the deploy gets a forecast for. Each list has an hour per
// item from the file's start, with null where Open-Meteo had nothing.
export interface ForecastPoint {
  name: string
  lat: number
  lon: number
  // Whole degrees
  temperature: (number | null)[]
  // Percent
  rainChance: (number | null)[]
  // WMO weather codes
  code: (number | null)[]
}

// One of the beach spots down the coast the deploy gets the sea's forecast for (ADR-028). Each list
// has a day per item from the day of the file's start, with null where there's nothing to say.
export interface CoastPoint {
  name: string
  lat: number
  lon: number
  // The sea a few km out, as the day's average in whole degrees
  water: (number | null)[]
  // The hour the sea breeze comes in, only for the first three days
  breeze: (number | null)[]
}

// public/weather.json, fetched in every deploy and never committed (ADR-019)
export interface WeatherFile {
  // When the deploy asked for it
  fetched: string
  // The first hour in the lists, in Perth time
  start: string
  points: ForecastPoint[]
  // Missing when that part of the fetch failed, or from a deploy before it went in
  coast?: CoastPoint[]
}

// The point nearest the spot the picks are measured from, with the time its lists start at
export type Forecast = ForecastPoint & { startsAt: number }

export interface Hour {
  temperature: number
  rainChance: number
  code: number
}

// The weather for the line under the title, and how VoiceOver should say it
export interface WeatherNote {
  text: string
  spoken: string
}

const HOUR_MS = 60 * 60 * 1000

// More likely than not, which is how a chance of rain reads on any forecast
const WET_CHANCE = 50
// The Bureau of Meteorology's climate statistics count a day of 35° or more as a hot one
const HOT = 35
// From mid morning until the sea breeze has usually come in, which is when the heat's in a bush trail
const DAYTIME_FROM_HOUR = 10
const DAYTIME_UNTIL_HOUR = 18

const WET_WORDS = ['rain', 'showers', 'storms']

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

export function forecastNear(
  file: WeatherFile,
  here: LatLon,
): Forecast | undefined {
  let nearest: { point: ForecastPoint; km: number } | undefined
  for (const point of file.points) {
    const km = distanceKm(here, point)
    if (!nearest || km < nearest.km) nearest = { point, km }
  }
  return nearest && { ...nearest.point, startsAt: Date.parse(file.start) }
}

// The hour `at` falls in, or nothing when the forecast doesn't reach it or has a gap there. Perth
// has no daylight saving, so every hour from the start is a whole hour on its clock.
export function hourAt(forecast: Forecast, at: Date): Hour | undefined {
  const index = Math.floor((at.getTime() - forecast.startsAt) / HOUR_MS)
  const temperature = forecast.temperature[index]
  const rainChance = forecast.rainChance[index]
  const code = forecast.code[index]
  if (temperature == null || rainChance == null || code == null) {
    return undefined
  }
  return { temperature, rainChance, code }
}

// Open-Meteo's WMO codes in a few plain words. Perth never gets snow, so that just gets the
// temperature.
export function weatherWord(code: number): string | undefined {
  if (code <= 1) return 'clear'
  if (code === 2) return 'some cloud'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 80 && code <= 82) return 'showers'
  if (code >= 95 && code <= 99) return 'storms'
  return undefined
}

const isWetWord = (word: string | undefined): word is string =>
  word !== undefined && WET_WORDS.includes(word)

const isWetHour = ({ rainChance, code }: Hour) =>
  rainChance >= WET_CHANCE || isWetWord(weatherWord(code))

// This hour and the next, since an outing takes a while. Nothing at all when the forecast doesn't
// cover this hour, so the picks go on as if there were no weather.
function comingHours(forecast: Forecast, now: Date): Hour[] {
  const current = hourAt(forecast, now)
  if (!current) return []
  const next = hourAt(forecast, new Date(now.getTime() + HOUR_MS))
  return next ? [current, next] : [current]
}

export function isWet(forecast: Forecast, now: Date): boolean {
  return comingHours(forecast, now).some(isWetHour)
}

function isDaytime(now: Date): boolean {
  const { hour } = perthTime(now)
  return hour >= DAYTIME_FROM_HOUR && hour < DAYTIME_UNTIL_HOUR
}

export function isHot(forecast: Forecast, now: Date): boolean {
  return (
    isDaytime(now) &&
    comingHours(forecast, now).some(({ temperature }) => temperature >= HOT)
  )
}

// The worst of the wet hours, the way Open-Meteo picks a day's code, or "rain likely" when it's only
// the chance that says so
function wettestWord(wetHours: Hour[]): string {
  const word = weatherWord(Math.max(...wetHours.map(({ code }) => code)))
  return isWetWord(word) ? word : 'rain likely'
}

// "24° clear" for the hour it is, or "18° rain likely" when the rain's coming next hour
function describeNow(forecast: Forecast, now: Date): WeatherNote | undefined {
  const hour = hourAt(forecast, now)
  if (!hour) return undefined
  const word = isWet(forecast, now)
    ? wettestWord(comingHours(forecast, now).filter(isWetHour))
    : weatherWord(hour.code)
  const degrees = `${hour.temperature}°`
  return word
    ? {
        text: `${degrees} ${word}`,
        spoken: `${hour.temperature} degrees, ${word}`,
      }
    : { text: degrees, spoken: `${hour.temperature} degrees` }
}

const isKnown = <T>(value: T | undefined): value is T => value !== undefined

// The day's daytime hours that are still to come, from 10 am or from the hour it is now, whichever's
// later, or nothing when the forecast misses any of them. weather.json starts at the hour of the
// deploy, so going from 10 am would leave a Saturday with no weather from the 11:17 am deploy on.
function daytimeHours(
  forecast: Forecast,
  day: Date,
  now: Date,
): Hour[] | undefined {
  const hourNow = Math.floor((now.getTime() - day.getTime()) / HOUR_MS)
  const hours: (Hour | undefined)[] = []
  for (
    let hour = Math.max(DAYTIME_FROM_HOUR, hourNow);
    hour < DAYTIME_UNTIL_HOUR;
    hour++
  ) {
    hours.push(hourAt(forecast, new Date(day.getTime() + hour * HOUR_MS)))
  }
  const known = hours.filter(isKnown)
  return known.length === hours.length ? known : undefined
}

// "Sat 33°" with the daytime high, or "Sun showers" when rain's likely at some point in the day,
// since that's what matters more
function describeDay(
  forecast: Forecast,
  day: Date,
  now: Date,
): WeatherNote | undefined {
  const hours = daytimeHours(forecast, day, now)
  if (!hours) return undefined
  const { weekday } = perthTime(day)
  const wetHours = hours.filter(isWetHour)
  if (wetHours.length > 0) {
    const word = wettestWord(wetHours)
    return {
      text: `${WEEKDAYS[weekday]} ${word}`,
      spoken: `${word} on ${WEEKDAY_NAMES[weekday]}`,
    }
  }
  const high = Math.max(...hours.map(({ temperature }) => temperature))
  return {
    text: `${WEEKDAYS[weekday]} ${high}°`,
    spoken: `${high} degrees on ${WEEKDAY_NAMES[weekday]}`,
  }
}

// The weekend days whose daytime isn't over yet, so on a Sunday, or a Saturday evening, it's just
// Sunday. All or nothing, since half a weekend's weather would read as if the other day had none.
function describeWeekend(
  forecast: Forecast,
  now: Date,
): WeatherNote | undefined {
  const { start } = thisWeekend(now)
  const days = [start, addDays(start, 1)].filter(
    (day) => day.getTime() + DAYTIME_UNTIL_HOUR * HOUR_MS > now.getTime(),
  )
  const described = days
    .map((day) => describeDay(forecast, day, now))
    .filter(isKnown)
  if (described.length < days.length) return undefined
  return {
    text: described.map(({ text }) => text).join(' · '),
    spoken: described.map(({ spoken }) => spoken).join(' and '),
  }
}

// What goes on the line under the title, or nothing when the forecast doesn't cover it. Tonight
// gets the hour the evening starts, the one its picks are ranked for (ADR-023).
export function describeWeather(
  forecast: Forecast,
  when: When,
  now: Date,
): WeatherNote | undefined {
  if (when === 'now') return describeNow(forecast, now)
  if (when === 'tonight') return describeNow(forecast, tonight(now).start)
  return describeWeekend(forecast, now)
}
