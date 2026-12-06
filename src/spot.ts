import type { LatLon } from './distance.ts'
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
