import { useEffect, useState } from 'react'
import { keepingLastGood } from './fetch-again.ts'
import type { WeatherFile } from './weather.ts'

// weather.json is fetched in every deploy like the events (ADR-019), and a deploy where Open-Meteo
// was down ships without one
async function fetchWeather(): Promise<WeatherFile> {
  const response = await fetch(`${import.meta.env.BASE_URL}weather.json`)
  if (!response.ok) throw new Error(`weather.json answered ${response.status}`)
  const body: unknown = await response.json()
  const { start, points } =
    typeof body === 'object' && body !== null
      ? (body as Partial<Record<keyof WeatherFile, unknown>>)
      : {}
  if (typeof start !== 'string' || Number.isNaN(Date.parse(start))) {
    throw new Error('weather.json has no start')
  }
  if (!Array.isArray(points)) throw new Error('weather.json has no points')
  return body as WeatherFile
}

// Undefined while it loads, so the picks wait for it rather than reshuffle when it lands, and null
// when there's none. The weather's extra, so then the screen goes on exactly as it did without it.
// It's fetched again each time now catches up, keeping the forecast it has if that fails.
export function useWeather(now: Date): WeatherFile | null | undefined {
  const [weather, setWeather] = useState<WeatherFile | null>()
  const [load] = useState(() => keepingLastGood(fetchWeather))

  useEffect(() => {
    let isCurrent = true
    load().then(
      (loaded) => isCurrent && setWeather(loaded),
      () => isCurrent && setWeather(null),
    )
    return () => {
      isCurrent = false
    }
  }, [load, now])

  return weather
}
