import { distanceKm } from '../src/distance.ts'
import type { Event } from '../src/event.ts'
import { isDistinct, wordsOf } from '../src/venue-names.ts'
import { DAY_MS, toPerthIso } from '../src/perth-time.ts'

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

// Each feed is one of these, so a new one is a new file and a line in fetch-events.ts. A key comes
// from an Actions secret through process.env, never the phone (ADR-014).
export interface EventSource {
  name: string
  fetchEvents(fetcher: Fetcher): Promise<Event[]>
}

// The screen only needs today and the coming weekend, and a few days spare covers a late deploy
export const WINDOW_DAYS = 10

// For a class or a business event a source files under the wrong category. Word by word, so
// "Classic" and "Masterclass" don't count.
export const NOT_AN_OUTING =
  /\b(?:class(?:es)?|playgroups?|roundtables?|networking|workshops?|seminars?|conferences?|webinars?|support groups?|info(?:rmation)? sessions?)\b/i

// The acronyms in the 7 Dec events' names and venues, plus two of the City of Perth's sites and the
// AFL from a permit, which stay in capitals when a name comes out of them
const KEEP_CAPS = new Set([
  'AFL',
  'AJ',
  'ECU',
  'PCEC',
  'RPYC',
  'UWA',
  'WA',
  'WFAC',
  'WWE',
])
const SMALL_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'for',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
])
// What a name's parts are split by, like "Festive Flicks | The Grinch" or "WFAC: Blak Christmas"
const ENDS_A_PART = /[|:–-]$/

// "UNIVERSITY OF WA" is University of WA. The acronym check ignores brackets and the like, so
// "(ECU)" stays (ECU).
export function titleCase(text: string): string {
  const words = text.toLowerCase().split(' ')
  return words
    .map((word, index) => {
      // Like FRINGE WORLD's LIGHTBOX27, or 3D
      const hasNumber = /\p{L}/u.test(word) && /\d/.test(word)
      if (
        hasNumber ||
        KEEP_CAPS.has(word.replace(/[^a-z]/g, '').toUpperCase())
      ) {
        return word.toUpperCase()
      }
      const startsAPart = index === 0 || ENDS_A_PART.test(words[index - 1])
      if (!startsAPart && SMALL_WORDS.has(word)) return word
      return word.replace(/\p{L}/u, (letter) => letter.toUpperCase())
    })
    .join(' ')
}

// Some sources shout a name, like Visit Perth's FREE FESTIVE FLICKS FOR KIDS | ABOMINABLE. One with
// any lower case is left as it was written, since "Return of the GODZ" is how the show spells it.
export const outOfCapitals = (name: string) =>
  /\p{Ll}/u.test(name) ? name : titleCase(name)

const hasPosition = ({ lat, lon }: Event) =>
  Number.isFinite(lat) && Number.isFinite(lon)

const byStart = (a: Event, b: Event) =>
  Date.parse(a.start) - Date.parse(b.start)

// Drops what's ended, starts too far out or has nowhere to pin, soonest first
export function upcomingEvents(events: Event[], now: Date): Event[] {
  const until = now.getTime() + WINDOW_DAYS * DAY_MS
  return events
    .filter(
      (event) =>
        hasPosition(event) &&
        Date.parse(event.end) > now.getTime() &&
        Date.parse(event.start) < until,
    )
    .sort(byStart)
}

interface Failure {
  source: string
  reason: string
}

// A source that fails just leaves its events out, so the deploy still goes ahead
export async function collectEvents(
  sources: EventSource[],
  fetcher: Fetcher,
  now: Date,
): Promise<{
  events: Event[]
  failures: Failure[]
  counts: Record<string, number>
}> {
  const results = await Promise.allSettled(
    sources.map(async (source) => source.fetchEvents(fetcher)),
  )
  const events: Event[] = []
  const failures: Failure[] = []
  const counts = new Map(sources.map(({ name }) => [name, 0]))
  results.forEach((result, index) => {
    const { name } = sources[index]
    if (result.status === 'fulfilled') {
      const upcoming = upcomingEvents(result.value, now)
      counts.set(name, upcoming.length)
      for (const event of upcoming) {
        events.push({ ...event, name: outOfCapitals(event.name) })
      }
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason)
      failures.push({ source: name, reason })
    }
  })
  return {
    events: events.sort(byStart),
    failures,
    counts: Object.fromEntries(counts),
  }
}

// About the size of a park or a square, so one market doesn't match the next street's
const SAME_SPOT_KM = 0.2
// Two sources can pin one venue on a big site a few hundred metres apart, like Visit Perth's
// Lotterywest Films 280 m from the festival's Somerville Auditorium at UWA. So two sources' copies
// with the very same name can be about a campus apart (ADR-046).
const SAME_SITE_KM = 0.5
// Words that don't tell two events apart, and a year on the end
const FILLER = new Set([
  'the',
  'a',
  'an',
  'and',
  'of',
  'at',
  'on',
  'in',
  'perth',
])

function nameWords(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((word) => word && !FILLER.has(word) && !/^\d{4}$/.test(word)),
  )
}

// Each name's words without its venue's, unless that leaves one of them with none
function telling(
  a: string,
  b: string,
  venues: string[],
): [Set<string>, Set<string>] {
  const venueWords = new Set(venues.flatMap((venue) => [...nameWords(venue)]))
  const withoutVenues = (words: Set<string>) =>
    new Set([...words].filter((word) => !venueWords.has(word)))
  const [allA, allB] = [nameWords(a), nameWords(b)]
  const [restA, restB] = [withoutVenues(allA), withoutVenues(allB)]
  return restA.size === 0 || restB.size === 0 ? [allA, allB] : [restA, restB]
}

// Most of the shorter name's words are in the longer one, so "Latin Market" matches "Perth Latin
// Market at Wellington Square" but "Christmas Concert" doesn't match "Christmas Market". The venue's
// words don't count, so two films at Lotterywest Films don't match on the cinema's name, unless
// one name is nothing but its venue.
export function similarNames(
  a: string,
  b: string,
  venues: string[] = [],
): boolean {
  const [wordsA, wordsB] = telling(a, b, venues)
  const shared = [...wordsA].filter((word) => wordsB.has(word)).length
  const fewer = Math.min(wordsA.size, wordsB.size)
  return fewer > 0 && shared / fewer >= 0.6
}

// Word for word the same once the venue's left out, like Visit Perth's "Guided by Horses at
// Lotterywest Films" and the festival's "Guided by Horses"
export function sameName(a: string, b: string, venues: string[] = []): boolean {
  const [wordsA, wordsB] = telling(a, b, venues)
  return (
    wordsA.size > 0 &&
    wordsA.size === wordsB.size &&
    [...wordsA].every((word) => wordsB.has(word))
  )
}

type Span = Pick<Event, 'start' | 'end'>

const overlap = (a: Span, b: Span) =>
  Date.parse(a.start) < Date.parse(b.end) &&
  Date.parse(b.start) < Date.parse(a.end)

// FRINGE WORLD's list has its own id on every session and never has one twice, while its venues
// have shows in different rooms at the same time, like The Office Comedy Show and 100% Dark Comedy
// Show at MC Hub, which match on "comedy show" (ADR-035). Perth Festival's program has each
// session once too (ADR-046).
const LISTS_EACH_SESSION_ONCE = new Set(['fringe-world', 'perth-festival'])

// Every quiz night is "Quiz night at" its pub, and once the venues' words are out that's all two
// quizzes a few doors apart have left, like the Sandbar's and the Galway Hooker's on Scarborough's
// Esplanade. So a quiz is only the same as another when their venues share a word that says which
// place it is, like Stories in Stories and Stories Pourhouse (ADR-051).
function quizAtAnotherVenue(a: Event, b: Event): boolean {
  if (a.type !== 'quiz' && b.type !== 'quiz') return false
  const words = new Set(wordsOf(a.venue).filter(isDistinct))
  return !wordsOf(b.venue).some((word) => isDistinct(word) && words.has(word))
}

function nearAndAlike(a: Event, b: Event): boolean {
  if (quizAtAnotherVenue(a, b)) return false
  const venues = [a.venue, b.venue]
  const distance = distanceKm(a, b)
  if (distance <= SAME_SPOT_KM) return similarNames(a.name, b.name, venues)
  return (
    a.source !== b.source &&
    distance <= SAME_SITE_KM &&
    sameName(a.name, b.name, venues)
  )
}

// One source only lists a thing twice as two pages for the same session, so from the same source
// they need to start together in the same room too, or two gigs at one bar the same night would be
// one, like the Rosemount's The Chats and Alexandria in its front bar, which share "Australia Tour"
// (ADR-050)
const sameEvent = (a: Event, b: Event) =>
  overlap(a, b) &&
  (a.source !== b.source ||
    (a.start === b.start &&
      a.venue === b.venue &&
      !LISTS_EACH_SESSION_ONCE.has(a.source))) &&
  nearAndAlike(a, b)

// The days of an all-day event that none of its copies touch, with days in a row joined back up
function daysLeft(event: Event, copies: Event[]): Event[] {
  const runs: Event[] = []
  const end = Date.parse(event.end)
  for (let start = Date.parse(event.start); start < end; start += DAY_MS) {
    const day = {
      start: toPerthIso(new Date(start)),
      end: toPerthIso(new Date(start + DAY_MS)),
    }
    if (copies.some((copy) => overlap(day, copy))) continue
    const run = runs[runs.length - 1]
    if (run?.end === day.start) run.end = day.end
    else {
      const id =
        day.start === event.start
          ? event.id
          : `${event.id}:${day.start.slice(0, 10)}`
      runs.push({ ...event, ...day, id })
    }
  }
  return runs
}

// A venue's own list has its own times, like the Astor's 8 pm for Joost Klein where Eventfinda had
// 5 pm, which is 8 pm in Sydney (ADR-048, ADR-050), and so does a trivia company's, like Dux Nuts'
// 6:30 pm quiz at Stories where Visit Perth has 6 pm (ADR-051). The Arts and Culture Trust's
// sessions and prices come from its own box office (ADR-049). Perth Festival's copy has the show's own start, where
// Visit Perth's films start when the doors open, and Eventfinda's sessions and prices come from
// the tickets, so theirs are the copies that stay, in that order (ADR-018, ADR-046).
const FIRST_CHOICES = [
  'rac-arena',
  'astor-theatre',
  'lyrics-underground',
  'metro-city',
  'rosemount',
  'mojos',
  'freo-social',
  'crown-theatre',
  'hbf-park',
  'arts-culture-trust',
  'dux-nuts',
  'quizmeisters',
  'bamboozled',
  'perth-festival',
  'eventfinda',
]

const choice = ({ source }: Event) => {
  const index = FIRST_CHOICES.indexOf(source)
  return index < 0 ? FIRST_CHOICES.length : index
}

// When two listings with times are the same thing, a venue's own copy stays, then the festival's,
// then Eventfinda's over Visit Perth's, and between two from the same source, like two Visit Perth
// pages for one free film, the one whose id comes first does. The sources' order can change between runs, and
// the id is what a saved pick and a shared link hold on to, so it has to be the same one every time.
// The copy that stays gets what it's missing from the ones that go, so the Astor's own Joost Klein
// night still says live music and has Eventfinda's ticket price. Each listing maps to what ships.
function listingsToKeep(listings: Event[]): Map<Event, Event> {
  const firstChoiceFirst = [...listings].sort(
    (a, b) => choice(a) - choice(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
  const kept = new Map<Event, Event>()
  for (const listing of firstChoiceFirst) {
    const same = [...kept.keys()].find((other) => sameEvent(listing, other))
    if (!same) kept.set(listing, listing)
    else kept.set(same, filledIn(kept.get(same) ?? same, listing))
  }
  return kept
}

function filledIn(staying: Event, going: Event): Event {
  const filled = { ...staying }
  if (!filled.type && going.type) filled.type = going.type
  if (filled.price === 'unknown' && going.price !== 'unknown') {
    filled.price = going.price
    if (going.priceFrom !== undefined) filled.priceFrom = going.priceFrom
  }
  // A real end for the same session beats the staying copy's guess
  if (
    filled.endGuessed &&
    !going.endGuessed &&
    going.start === filled.start &&
    Date.parse(going.end) > Date.parse(going.start)
  ) {
    filled.end = going.end
    delete filled.endGuessed
  }
  return filled
}

// A City of Perth permit only has its days, so on the days a listing with times has the same thing
// in the same spot, the listing with its times and link is the one that stays. The permit keeps its
// other days, so a weekend market Eventfinda only lists on the Saturday still shows on the Sunday.
export function withoutDuplicates(events: Event[]): Event[] {
  const kept = listingsToKeep(events.filter((event) => !event.allDay))
  return events.flatMap((event) => {
    if (!event.allDay) {
      const shipped = kept.get(event)
      return shipped ? [shipped] : []
    }
    const copies = [...kept.values()].filter((listing) =>
      sameEvent(event, listing),
    )
    return copies.length > 0 ? daysLeft(event, copies) : [event]
  })
}

export interface SourceCount {
  source: string
  kept: number
  timed: number
  priced: number
  free: number
  typed: number
}

// Logged on every run, so it's easy to see what each source actually gives
export function countBySource(events: Event[]): SourceCount[] {
  const counts = new Map<string, SourceCount>()
  for (const event of events) {
    const count = counts.get(event.source) ?? {
      source: event.source,
      kept: 0,
      timed: 0,
      priced: 0,
      free: 0,
      typed: 0,
    }
    count.kept += 1
    if (!event.allDay) count.timed += 1
    if (event.priceFrom !== undefined) count.priced += 1
    if (event.price === 'free') count.free += 1
    if (event.type) count.typed += 1
    counts.set(event.source, count)
  }
  return [...counts.values()]
}
