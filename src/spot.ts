import { distanceKm, type LatLon } from './distance.ts'
import type { Suburb } from './place.ts'

const MOST_MATCHES = 8

// Lower case without accents or apostrophes, so "oconnor" finds O'Connor, and so does the curly
// apostrophe an iPhone keyboard types
const simplified = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .trim()

// Names that start with what's typed come first, then names with a word that starts with it, then
// names with it anywhere, each lot in the list's own order, which is by name. So "fre" gives
// Fremantle, then East, North and South Fremantle, and Alfred Cove last.
export function matchSuburbs(suburbs: Suburb[], typed: string): Suburb[] {
  const query = simplified(typed)
  if (!query) return []
  const rank = (name: string) => {
    if (name.startsWith(query)) return 0
    if (name.includes(` ${query}`)) return 1
    return name.includes(query) ? 2 : undefined
  }
  const ranked = suburbs.flatMap((suburb) => {
    const at = rank(simplified(suburb.name))
    return at === undefined ? [] : [{ suburb, at }]
  })
  // sort is stable, so each lot keeps its order by name
  return ranked
    .sort((a, b) => a.at - b.at)
    .slice(0, MOST_MATCHES)
    .map(({ suburb }) => suburb)
}

// A picked suburb stands in for the phone's location, whatever that's doing, until Use my
// location. So a denied location isn't a dead end. It only lasts while the app's open (ADR-016).
// A shared round's suburb point stands in the same way until Show picks near me (ADR-022).
export function measuredFrom<Location>(
  picked: LatLon | undefined,
  location: Location,
): Location | { status: 'found'; here: LatLon } {
  return picked ? { status: 'found', here: picked } : location
}

// Where OpenStreetMap labels the city
const PERTH: LatLon = { lat: -31.9559, lon: 115.86058 }

// Yanchep, Rockingham and the hills are all within about 45 km, and nothing past here could have a
// place within Drive's 15 km
const PERTH_KM = 60

// How far it is to Perth when the phone's somewhere the app has nothing for, like a recruiter's
// laptop in Sydney, or undefined anywhere in Perth
export function kmFromPerth(here: LatLon): number | undefined {
  const km = distanceKm(here, PERTH)
  return km > PERTH_KM ? km : undefined
}

export function describeFarAway(km: number, suburb?: string): string {
  const rounded = km >= 100 ? Math.round(km / 10) * 10 : Math.round(km)
  const distance = `You're ${rounded.toLocaleString('en-AU')} km from Perth`
  return suburb
    ? `${distance}, so here's ${suburb}.`
    : `${distance}, and Out and About only covers Perth for now.`
}

// Somewhere with plenty on at most times of day, for a tap to start from without a location
const STARTERS = ['Northbridge', 'Fremantle', 'Cottesloe', 'Perth']

export function starterSpots(suburbs: Suburb[]): Suburb[] {
  return STARTERS.flatMap((name) => {
    const found = suburbs.find((suburb) => suburb.name === name)
    return found ? [found] : []
  })
}
