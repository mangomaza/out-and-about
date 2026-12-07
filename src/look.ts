import type { LatLon } from './distance.ts'
import { sunTimes } from './sun.ts'

// Sky pool by day and Pink Lake neon at night (ADR-030)
export type Look = 'day' | 'night'

// Sunset only moves about a minute across the metro area, so the look goes by the city's
const PERTH: LatLon = { lat: -31.9523, lon: 115.8613 }

// Night in dark mode, and also after sunset in light mode, since that's when it mostly gets opened
export function lookAt(at: Date, prefersDark: boolean): Look {
  if (prefersDark) return 'night'
  const { sunrise, sunset } = sunTimes(at, PERTH)
  return at < sunrise || at >= sunset ? 'night' : 'day'
}
