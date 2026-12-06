import { distanceKm, type LatLon } from './distance.ts'
import { weekendName } from './event-filters.ts'
import { clockLabel, perthTime, WEEKDAYS } from './perth-time.ts'
import type { Place } from './place.ts'
import { RANGE_KM } from './ranking.ts'
import type { When } from './switches.ts'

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

// "Northbridge · Sat 6:40 pm" under the title, or "Northbridge · This weekend" (Next weekend on a
// Sunday night), in Perth time. A
// picked suburb goes by its own name, since the closest place to its point can carry the one next door.
export function describeWhereAndWhen(
  places: Place[],
  here: LatLon,
  when: When,
  now: Date,
  picked?: string,
): string {
  const time =
    when === 'weekend'
      ? weekendName(now)
      : `${WEEKDAYS[perthTime(now).weekday]} ${clockLabel(now)}`
  const suburb = picked ?? nearestSuburb(places, here)
  return suburb ? `${suburb} · ${time}` : time
}
