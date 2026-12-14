import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { positionFromQuery } from './location.ts'
import { keyOf, pickFor, sessionsOf } from './pick-key.ts'
import type { Place, Suburb } from './place.ts'
import type { Mode } from './ranking.ts'
import type { When } from './switches.ts'
import type { Choices } from './widen.ts'

// Picks sent to a friend: the Saved list or a single card, closest first from the suburb point
// they were near, with an event as its listing rather than one session, that point, and whether the
// cards read for Walk or Drive and Now, Tonight or This weekend (ADR-022, ADR-023)
export interface SharedRound {
  ids: string[]
  at: LatLon
  mode: Mode
  when: When
}

const SHARED_PARAMS = ['picks', 'at', 'mode', 'when']

// The suburb whose point is closest. The link carries that point, never the phone's own position,
// so all it gives away is the suburb.
export function closestSuburb(
  suburbs: Suburb[],
  here: LatLon,
): Suburb | undefined {
  let closest: { suburb: Suburb; km: number } | undefined
  for (const suburb of suburbs) {
    const km = distanceKm(here, suburb)
    if (!closest || km < closest.km) closest = { suburb, km }
  }
  return closest?.suburb
}

// 5 decimal places, the way places.json stores the suburbs (ADR-016)
const rounded = (value: number) => Math.round(value * 1e5) / 1e5

// A link holds this many picks at most, which keeps it well under the length a chat app will take
// even when every one is a long event listing. A Saved list's rarely anywhere near it.
export const SHARED_MAX = 50

// The title and link for the share sheet when the Saved tab sends its list, like
// ".../?picks=way%2F4242,node%2F77&at=-32.05502,115.74629&mode=walk&when=now". The list on screen is
// closest first from the phone, so its order would give away where the phone is. The link has the
// closest suburb's point instead and the picks closest first from there, so it only depends on the
// suburb and what's saved (ADR-022). Each id is encoded on its own and the commas between them
// aren't, so an id with a comma in it can't split in two. Without any suburbs there's no point to
// send but the phone's own, so then there's no link.
export function savedToShare(
  site: string,
  suburbs: Suburb[],
  here: LatLon,
  picks: (Place | Event)[],
  { mode, when }: { mode: Mode; when: When },
): { title: string; url: string } | undefined {
  const suburb = closestSuburb(suburbs, here)
  if (!suburb || picks.length === 0) return undefined
  const from = { lat: rounded(suburb.lat), lon: rounded(suburb.lon) }
  const ids = picks
    .map((pick) => ({ key: keyOf(pick), km: distanceKm(from, pick) }))
    .sort((a, b) => a.km - b.km || a.key.localeCompare(b.key))
    .slice(0, SHARED_MAX)
    .map(({ key }) => encodeURIComponent(key))
    .join(',')
  return {
    title: `Out and About picks near ${suburb.name}`,
    url: `${site}?picks=${ids}&at=${from.lat},${from.lon}&mode=${mode}&when=${when}`,
  }
}

// The value as it is in the address. URLSearchParams would decode an id's own %2C into a comma
// before the ids get split.
function rawParam(search: string, name: string): string | undefined {
  const prefix = `${name}=`
  return search
    .replace(/^\?/, '')
    .split('&')
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)
}

function idsFrom(raw: string): string[] {
  try {
    const ids = raw.split(',').map(decodeURIComponent)
    return [...new Set(ids.filter((id) => id !== ''))].slice(0, SHARED_MAX)
  } catch {
    // A broken % escape
    return []
  }
}

const isMode = (value: string | null): value is Mode =>
  value === 'walk' || value === 'drive'
const isWhen = (value: string | null): value is When =>
  value === 'now' || value === 'tonight' || value === 'weekend'

// All four have to be there and make sense, or it's the normal screen
export function readSharedRound(search: string): SharedRound | undefined {
  const params = new URLSearchParams(search)
  const ids = idsFrom(rawParam(search, 'picks') ?? '')
  const at = positionFromQuery(search)
  const mode = params.get('mode')
  const when = params.get('when')
  if (ids.length === 0 || !at || !isMode(mode) || !isWhen(when)) {
    return undefined
  }
  return { ids, at, mode, when }
}

// What the address opens. A shared round's at is where its picks were measured from. A link with
// picks that don't read right gets the normal screen from the phone's location, since a friend
// would be stuck at someone else's suburb otherwise, and ?at= on its own is still the demo spot.
export function readLink(search: string): {
  shared?: SharedRound
  demo?: LatLon
} {
  const shared = readSharedRound(search)
  if (shared) return { shared }
  return new URLSearchParams(search).has('picks')
    ? {}
    : { demo: positionFromQuery(search) }
}

// The address once Show picks near me has been tapped, keeping anything else that was on it
export function withoutSharedParams(href: string): string {
  const url = new URL(href)
  for (const name of SHARED_PARAMS) url.searchParams.delete(name)
  return url.href
}

// The shared picks that are still about, in the order they were sent: a place that's still in
// places.json, and a show that still has a session in events.json that hasn't ended, the one on for
// the link's when if there is one. The rest just don't show, and the banner says how many. A show
// has only finished when events.json has its sessions and they're all over. Anything else that's
// not there could be from a source that failed at this deploy or an events.json that didn't load,
// so it's only missing.
export function stillOn(
  ids: string[],
  places: Place[],
  events: Event[],
  when: When,
  now: Date,
): { picks: (Place | Event)[]; finished: number; missing: number } {
  const picks: (Place | Event)[] = []
  let finished = 0
  for (const id of ids) {
    const pick = pickFor(id, places, events, when, now)
    if (pick) picks.push(pick)
    else if (sessionsOf(id, events).length > 0) finished++
  }
  return { picks, finished, missing: ids.length - picks.length - finished }
}

// "1 of these has finished.", "2 of these aren't in today's listings." or both, with only the first
// count saying "of these"
function describeGone(finished: number, missing: number): string | undefined {
  const [first, second] = [
    finished > 0 && `${finished} ${finished === 1 ? 'has' : 'have'} finished`,
    missing > 0 &&
      `${missing} ${missing === 1 ? "isn't" : "aren't"} in today's listings`,
  ].filter((part) => part !== false)
  if (!first) return undefined
  return `${first.replace(' ', ' of these ')}${second ? ` and ${second}` : ''}.`
}

// The banner's note under its heading, and what VoiceOver hears when the shared picks show
export function describeShared(
  showing: number,
  finished: number,
  missing: number,
): { note?: string; spoken: string } {
  if (showing === 0) {
    const note =
      missing === 0
        ? 'These picks have all finished.'
        : "These picks aren't in today's listings."
    return { note, spoken: note }
  }
  const shared = `${showing} ${showing === 1 ? 'pick' : 'picks'} shared with you.`
  const note = describeGone(finished, missing)
  return note ? { note, spoken: `${shared} ${note}` } : { spoken: shared }
}

// What the switches show on a shared round. Its mode and when set how the cards read, and it's
// every kind, free or not, since it's exactly the picks that were sent.
export const sharedChoices = ({ mode, when }: SharedRound): Choices => ({
  mode,
  when,
  freeOnly: false,
  mood: 'all',
  withKids: false,
})

// A switch changed. On a shared round that leaves it, and the change lands on your own choices
// rather than the round's, so the link's mode never gets remembered and a friend tapping Drive
// gets their own picks.
export const afterSwitch = (
  own: Choices,
  change: Partial<Choices>,
): Choices => {
  const next = { ...own, ...change }
  if (change.mode) delete next.extendedDrive
  return next
}

// The share sheet where there is one, and the clipboard where there isn't, like desktop Chrome.
// Gives back what VoiceOver should hear, which is nothing for the share sheet, since the sheet
// speaks for itself.
export async function sendLink(
  data: { title: string; url: string },
  share: ((data: ShareData) => Promise<void>) | undefined,
  copy: (text: string) => Promise<void>,
): Promise<string | undefined> {
  if (share) {
    try {
      await share(data)
    } catch {
      // Closing the sheet without sending is an AbortError, and there's nothing to say about that
    }
    return undefined
  }
  try {
    await copy(data.url)
    return 'Link copied.'
  } catch {
    return "Couldn't copy the link."
  }
}
