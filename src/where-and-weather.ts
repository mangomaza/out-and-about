import { distanceKm, type LatLon } from './distance.ts'
import type { Place } from './place.ts'
import { RANGE_KM } from './ranking.ts'
import type { WeatherNote } from './weather.ts'

// The suburb of the closest place, as long as it's close enough to be where you are
function nearestSuburb(places: Place[], here: LatLon): string | undefined {
  let nearest: { suburb: string; km: number } | undefined
  for (const { suburb, ...place } of places) {
    const km = distanceKm(here, place)
    if (suburb && km <= RANGE_KM.walk && (!nearest || km < nearest.km)) {
      nearest = { suburb, km }
    }
  }
  return nearest?.suburb
}

// A picked suburb goes by its own name, since the closest place can be across the boundary.
export function describeWhereAndWeather(
  places: Place[],
  here: LatLon,
  picked?: string,
  weather?: WeatherNote,
): string {
  const suburb = picked ?? nearestSuburb(places, here)
  return [suburb, weather?.text].filter(Boolean).join(' · ') || 'Near you'
}

export function speakWhereAndWeather(
  places: Place[],
  here: LatLon,
  picked: string | undefined,
  weather: WeatherNote,
): string {
  const suburb = picked ?? nearestSuburb(places, here)
  return suburb ? `${suburb}, ${weather.spoken}` : weather.spoken
}
