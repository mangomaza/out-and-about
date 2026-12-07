import { FACILITIES, type Facility } from './place.ts'

const NAMES: Record<Facility, string> = {
  playground: 'playground',
  dog_park: 'dog park',
  toilets: 'toilets',
  accessible_toilets: 'accessible toilets',
  bbq: 'BBQ',
  shade: 'shade',
  drinking_water: 'drinking water',
  showers: 'showers',
}

// One line under a card's detail, like what's at a park, how long a walk is or the sea at a beach
export interface AboutLine {
  // "Playground · toilets · BBQ"
  line: string
  // "Playground, toilets and BBQ", for the card's accessible name
  spoken: string
}

const capitalise = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

// What's at a park or beach, always in the same order with only the first word capitalised
// (ADR-024). Going through FACILITIES also leaves out anything a newer places.json has that this
// copy of the app doesn't know, since the service worker can pair an old app with new data. A place
// with accessible toilets has toilets too (ADR-033), and saying both would be saying it twice.
export function describeFacilities(
  facilities: readonly Facility[] = [],
): AboutLine | undefined {
  const names = FACILITIES.filter(
    (facility) =>
      facilities.includes(facility) &&
      !(facility === 'toilets' && facilities.includes('accessible_toilets')),
  ).map((facility) => NAMES[facility])
  if (names.length === 0) return undefined
  names[0] = capitalise(names[0])
  const last = names[names.length - 1]
  return {
    line: names.join(' · '),
    spoken:
      names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${last}` : last,
  }
}
