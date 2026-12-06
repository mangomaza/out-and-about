import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import type { Place } from './place.ts'
import { RANGE_KM, type Mode } from './ranking.ts'

const SAVED_KEY = 'out-and-about:saved'

// A saved place is just its id, since a place's id comes from OpenStreetMap and stays put. A saved
// event keeps when it ends as well, because an event drops out of events.json at the first deploy
// after it's over, and then the phone would have nothing left to tell an ended one from a source
// that failed to load (ADR-021).
export interface Saved {
  id: string
  ends?: string
}

const isSaved = (entry: unknown): entry is Saved =>
  typeof entry === 'object' &&
  entry !== null &&
  typeof (entry as Saved).id === 'string' &&
  ['string', 'undefined'].includes(typeof (entry as Saved).ends)

// The list lives on the phone only, so storage that's blocked or junk just means nothing's saved
export function loadSaved(storage: () => Pick<Storage, 'getItem'>): Saved[] {
  try {
    const stored: unknown = JSON.parse(storage().getItem(SAVED_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isSaved) : []
  } catch {
    return []
  }
}

export function storeSaved(
  storage: () => Pick<Storage, 'setItem'>,
  saved: Saved[],
): void {
  try {
    storage().setItem(SAVED_KEY, JSON.stringify(saved))
  } catch {
    // Blocked storage only means the list doesn't last past this open
  }
}

// The heart on a card saves it, or takes it off the list when it's already on it
export function toggleSaved(saved: Saved[], pick: Place | Event): Saved[] {
  if (saved.some(({ id }) => id === pick.id)) {
    return saved.filter(({ id }) => id !== pick.id)
  }
  return [
    ...saved,
    'end' in pick ? { id: pick.id, ends: pick.end } : { id: pick.id },
  ]
}

// An event comes off the list once it's over. Places stay, and one that's gone from places.json
// just doesn't show.
export function withoutEnded(saved: Saved[], now: Date): Saved[] {
  return saved.filter(
    ({ ends }) => ends === undefined || Date.parse(ends) > now.getTime(),
  )
}

// The Saved view is every saved pick that's still in the data, closest first, however far away it
// is and whether or not it's free, since it's your list
export function savedPicks(
  ids: ReadonlySet<string>,
  places: Place[],
  events: Event[],
  here: LatLon,
): (Place | Event)[] {
  return [...places, ...events]
    .filter(({ id }) => ids.has(id))
    .map((pick) => ({ pick, km: distanceKm(here, pick) }))
    .sort((a, b) => a.km - b.km)
    .map(({ pick }) => pick)
}

// A saved place can be across town, and "~470 min walk" isn't much use, so past walking range the
// rough time is by car
export const timedBy = (km: number, mode: Mode): Mode =>
  km > RANGE_KM.walk ? 'drive' : mode

// What VoiceOver hears on switching to the Saved view
export const describeSaved = (count: number) =>
  count === 0 ? 'Nothing saved yet.' : `${count} saved.`
