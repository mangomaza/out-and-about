import { distanceKm, type LatLon } from './distance.ts'
import { thisWeekend } from './event-filters.ts'
import type { AboutLine } from './facilities.ts'
import { clockLabel, DAY_MS, perthTime, startOfPerthDay } from './perth-time.ts'
import type { When } from './switches.ts'
import type { CoastPoint, WeatherFile } from './weather.ts'

const HOUR_MS = 60 * 60 * 1000
// The sea breeze has had its say by then, and there's no beach day left to plan around it
const EVENING_FROM_HOUR = 18

export function coastNear(
  coast: CoastPoint[],
  here: LatLon,
): CoastPoint | undefined {
  let nearest: { point: CoastPoint; km: number } | undefined
  for (const point of coast) {
    const km = distanceKm(here, point)
    if (!nearest || km < nearest.km) nearest = { point, km }
  }
  return nearest?.point
}

// Today for Now and Tonight, and for the weekend whichever day of it it is, or Saturday before then
function dayFor(when: When, now: Date): Date {
  const today = startOfPerthDay(now)
  if (when !== 'weekend') return today
  const saturday = thisWeekend(now).start
  return saturday > today ? saturday : today
}

const capitalise = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

// "Water 23° · sea breeze from about 1 pm" on the card of a beach on the sea (ADR-028). The breeze
// only shows for Now before the evening, since it's over by Tonight and a guess at its time for the
// weekend would be too shaky. Nothing at all when the file has no coast or doesn't reach the day.
export function describeSea(
  file: WeatherFile,
  beach: LatLon,
  when: When,
  now: Date,
): AboutLine | undefined {
  const point = file.coast && coastNear(file.coast, beach)
  if (!point) return undefined
  const day = dayFor(when, now)
  const index = Math.round(
    (day.getTime() - startOfPerthDay(new Date(file.start)).getTime()) / DAY_MS,
  )
  const water = point.water[index]
  const isDaytimeNow = when === 'now' && perthTime(now).hour < EVENING_FROM_HOUR
  const breeze = isDaytimeNow ? point.breeze[index] : undefined

  const parts: AboutLine[] = []
  if (water != null) {
    parts.push({ line: `water ${water}°`, spoken: `water ${water} degrees` })
  }
  if (breeze != null) {
    const text = `sea breeze from about ${clockLabel(new Date(day.getTime() + breeze * HOUR_MS))}`
    parts.push({ line: text, spoken: text })
  }
  if (parts.length === 0) return undefined
  return {
    line: capitalise(parts.map(({ line }) => line).join(' · ')),
    spoken: capitalise(parts.map(({ spoken }) => spoken).join(', ')),
  }
}
