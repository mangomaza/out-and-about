import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { keyOf, pickFor, sessionsOf } from './pick-key.ts'
import type { Place } from './place.ts'
import { RANGE_KM, type Mode } from './ranking.ts'
import type { When } from './switches.ts'

const SAVED_KEY = 'out-and-about:saved'

// A saved place is just its id, since a place's id comes from OpenStreetMap and stays put. A saved
// event is its listing, so every session of a show counts (src/pick-key.ts), and it keeps when the
// listing's last session ends as well, because an event drops out of events.json at the first
// deploy after it's over, and then the phone would have nothing left to tell an ended one from a
// source that failed to load (ADR-021).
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

// The heart on a card saves it, or takes it off the list when it's already on it, from any of a
// show's sessions
export function toggleSaved(saved: Saved[], pick: Place | Event): Saved[] {
  const key = keyOf(pick)
  if (saved.some(({ id }) => id === key)) {
    return saved.filter(({ id }) => id !== key)
  }
  return [...saved, 'end' in pick ? { id: key, ends: pick.end } : { id: key }]
}

const later = (a: string, b: string | undefined) =>
  b !== undefined && Date.parse(b) > Date.parse(a) ? b : a

// Each saved event goes by its listing and lasts until the last of its sessions in events.json
// ends, which only ever moves later, so a source that failed this deploy changes nothing. An event
// saved by one session's id before 7 Dec moves onto its listing here too, and two sessions of the
// same show saved back then become one.
export function withListings(saved: Saved[], events: Event[]): Saved[] {
  const byId = new Map<string, Saved>()
  for (const entry of saved) {
    if (entry.ends === undefined) {
      byId.set(entry.id, entry)
      continue
    }
    const sessions = sessionsOf(entry.id, events)
    const id = sessions.length > 0 ? keyOf(sessions[0]) : entry.id
    const ends = [byId.get(id)?.ends, ...sessions.map(({ end }) => end)].reduce(
      later,
      entry.ends,
    )
    byId.set(id, { id, ends })
  }
  return [...byId.values()]
}

// An event comes off the list once it's over. Places stay, and one that's gone from places.json
// just doesn't show.
export function withoutEnded(saved: Saved[], now: Date): Saved[] {
  return saved.filter(
    ({ ends }) => ends === undefined || Date.parse(ends) > now.getTime(),
  )
}

// The Saved view is every saved pick that's still in the data, closest first, however far away it
// is and whether or not it's free, since it's your list. A show is its next session, or the one on
// for the switch.
export function savedPicks(
  keys: ReadonlySet<string>,
  places: Place[],
  events: Event[],
  here: LatLon,
  when: When,
  now: Date,
): (Place | Event)[] {
  return [...keys]
    .flatMap((key) => pickFor(key, places, events, when, now) ?? [])
    .map((pick) => ({ pick, km: distanceKm(here, pick) }))
    .sort((a, b) => a.km - b.km)
    .map(({ pick }) => pick)
}

// A saved place can be across town, and "~470 min walk" isn't much use, so past walking range the
// rough time is by car
export const timedBy = (km: number, mode: Mode): Mode =>
  km > RANGE_KM.walk ? 'drive' : mode

// What the Saved view says, and what VoiceOver hears on switching to it. A saved pick that's still
// on the list but not in the data isn't over, since ended ones come off the list, so it's only
// missing from today's listings, like when a source failed at this deploy (ADR-021).
export function describeSaved(
  stored: number,
  shown: number,
): { note?: string; spoken: string } {
  if (stored === 0) {
    return {
      note: 'Nothing saved yet. Tap the heart on a card to keep it here.',
      spoken: 'Nothing saved yet.',
    }
  }
  const missing = stored - shown
  if (missing === 0) return { spoken: `${shown} saved.` }
  const note =
    missing === 1
      ? "1 saved pick isn't in today's listings."
      : `${missing} saved picks aren't in today's listings.`
  return { note, spoken: shown === 0 ? note : `${shown} saved. ${note}` }
}

// Only Safari on an iPhone or iPad has navigator.standalone, false in a tab and true in the Home
// Screen app. A tab's storage can be cleared after seven days without a visit and the app's isn't
// (ADR-021).
export const isSafariTab = (browser: { standalone?: boolean }) =>
  browser.standalone === false
