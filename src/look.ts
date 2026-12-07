import type { LatLon } from './distance.ts'
import { sunTimes } from './sun.ts'

// Sky pool by day and Pink Lake neon at night (ADR-030)
export type Look = 'day' | 'night'
export type LookChoice = 'auto' | Look

// Sunset only moves about a minute across the metro area, so the look goes by the city's
const PERTH: LatLon = { lat: -31.9523, lon: 115.8613 }

export function lookAt(at: Date, choice: LookChoice): Look {
  if (choice !== 'auto') return choice
  const { sunrise, sunset } = sunTimes(at, PERTH)
  return at < sunrise || at >= sunset ? 'night' : 'day'
}
