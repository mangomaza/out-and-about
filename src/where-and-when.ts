import { distanceKm, type LatLon } from './distance.ts'
import { weekendName } from './event-filters.ts'
import { clockLabel, perthTime, WEEKDAYS } from './perth-time.ts'
import type { Place } from './place.ts'
import { RANGE_KM } from './ranking.ts'
import type { When } from './switches.ts'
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

// "Sat 6:40 pm", or "6:40 pm · 24° clear" once there's weather, since Now is always today and the
// weekday was what pushed the line past the width beside Change on a 375 px phone. For the weekend
// the days' weather stands in for "This weekend" for the same reason, and the weekend switch says
// which weekend it is anyway (ADR-019). Tonight is "Tonight · 24° clear", with the weather for when
// the evening starts (ADR-023).
function timeAndWeather(when: When, now: Date, weather?: WeatherNote): string {
  if (when === 'weekend') return weather?.text ?? weekendName(now)
  if (when === 'tonight')
    return weather ? `Tonight · ${weather.text}` : 'Tonight'
  if (weather) return `${clockLabel(now)} · ${weather.text}`
  return `${WEEKDAYS[perthTime(now).weekday]} ${clockLabel(now)}`
}

// "Northbridge · Sat 6:40 pm" under the title, "Northbridge · Tonight", or "Northbridge · This
// weekend" (Next weekend on a Sunday night), in Perth time, with the weather on the end when there's
// a forecast for it. A picked suburb goes by its own name, since the closest place to its point can
// carry the one next door.
export function describeWhereAndWhen(
  places: Place[],
  here: LatLon,
  when: When,
  now: Date,
  picked?: string,
  weather?: WeatherNote,
): string {
  const time = timeAndWeather(when, now, weather)
  const suburb = picked ?? nearestSuburb(places, here)
  return suburb ? `${suburb} · ${time}` : time
}

// What VoiceOver reads for the line once the weather's on it. "Sat 33°" would come out as sat, and
// the weekend's name has no room on screen, so it's the line without the weather and then the
// weather in words.
export function speakWhereAndWhen(
  places: Place[],
  here: LatLon,
  when: When,
  now: Date,
  picked: string | undefined,
  weather: WeatherNote,
): string {
  const line = describeWhereAndWhen(places, here, when, now, picked)
  return `${line}, ${weather.spoken}`
}
