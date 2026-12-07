import { distanceKm, type LatLon } from './distance.ts'
import { isWeekendOver, tonight } from './event-filters.ts'
import {
  clockTime,
  isDinnerTime,
  minutesLeftOpen,
  perthWeekMinute,
  type WeeklyHours,
} from './hours.ts'
import { isForKids, type MoodChoice } from './mood.ts'
import { minutesAway, placeLabel } from './pick-details.ts'
import { FREE_ANY_TIME, type Kind, type Place } from './place.ts'
import type { Switches, When } from './switches.ts'

// Somewhere to go after an outdoor pick, so one pick turns into a plan, like a sunset at the beach
// and then gelato, or dinner (ADR-020, ADR-034)
const AFTER_KINDS: readonly Kind[] = ['cafe', 'dessert', 'bar', 'restaurant']

// A short walk from the pick, going by the same rough time the cards show (ADR-006), which comes to
// about 650 m in a straight line
export const AFTER_WALK_MINUTES = 10

// You'd go once you're done at the park or the beach, so it needs longer than the half hour a café's
// own card needs
const AFTER_OPEN_FOR = 60

const DAY = 1440

// This weekend has no now to go from, so it goes from 7 pm on the Saturday and the Sunday, which is
// just after a summer sunset and dinner time the rest of the year. In minutes since Monday midnight,
// like perthWeekMinute.
const EVENING = 19 * 60
const WEEKEND_EVENINGS = [
  { day: 'Sat', from: 5 * DAY + EVENING },
  { day: 'Sun', from: 6 * DAY + EVENING },
]

export interface After {
  place: Place
  km: number
  // "till 10 pm" for Now and Tonight, or "Sat and Sun till 10 pm" for This weekend
  opening: string
}

// "till 10 pm" when it's open for the hour from this minute of the week, or "all night" when it
// doesn't shut before the same time tomorrow. Without "open", which the line has no room for.
function openTill(hours: WeeklyHours, from: number): string | undefined {
  const left = minutesLeftOpen(hours, from)
  if (left < AFTER_OPEN_FOR) return undefined
  return left >= DAY ? 'all night' : `till ${clockTime(from + left)}`
}

// The weekend evenings still to come, and from Sunday evening next weekend's, the same as the
// weekend switch. "Sat and Sun till 10 pm" when they match, and otherwise just the first one, like
// "Sat till 11 pm", since a pub that shuts earlier on Sunday would put the line onto two.
function weekendOpening(hours: WeeklyHours, now: Date): string | undefined {
  const at = isWeekendOver(now) ? 0 : perthWeekMinute(now)
  const [first, second] = WEEKEND_EVENINGS.flatMap(({ day, from }) => {
    const till = from >= at ? openTill(hours, from) : undefined
    return till ? [{ day, till }] : []
  })
  if (!first) return undefined
  return first.till === second?.till
    ? `Sat and Sun ${first.till}`
    : `${first.day} ${first.till}`
}

// Tonight goes from 7 pm like the weekend evenings, or from the start of the evening once that's
// later (ADR-023)
function tonightOpening(hours: WeeklyHours, now: Date): string | undefined {
  const start = perthWeekMinute(tonight(now).start)
  const sevenPm = Math.floor(start / DAY) * DAY + EVENING
  return openTill(hours, Math.max(start, sevenPm))
}

function openingAfter(
  hours: WeeklyHours,
  when: When,
  now: Date,
): string | undefined {
  if (when === 'now') return openTill(hours, perthWeekMinute(now))
  if (when === 'tonight') return tonightOpening(hours, now)
  return weekendOpening(hours, now)
}

// A restaurant only once it's dinner time, the same as its own card in Now. Tonight and This
// weekend go from 7 pm, which always is.
const isTooEarly = (kind: Kind, when: When, now: Date) =>
  kind === 'restaurant' && when === 'now' && !isDinnerTime(perthWeekMinute(now))

// The nearest café, sweet treat, bar or restaurant a short walk from an outdoor pick or public
// art that'll still be open once you're done there, and isn't already one of the picks on screen.
// Free only says no to spending money, so then there's nothing, and With kids leaves the same ones
// out as it does from the deck, so only the sweet treats are left (ADR-034, ADR-039).
export function afterFor(
  pick: LatLon & { kind: Kind },
  places: Place[],
  onScreen: string[],
  { when, freeOnly, withKids }: Switches & Pick<MoodChoice, 'withKids'>,
  now: Date,
): After | undefined {
  if (freeOnly || !FREE_ANY_TIME.includes(pick.kind)) return undefined
  const nearby = places
    .filter(
      (place) =>
        AFTER_KINDS.includes(place.kind) &&
        (!withKids || isForKids(place)) &&
        !onScreen.includes(place.id) &&
        !isTooEarly(place.kind, when, now),
    )
    .map((place) => ({ place, km: distanceKm(pick, place) }))
    .filter(({ km }) => minutesAway(km, 'walk') <= AFTER_WALK_MINUTES)
    .sort((a, b) => a.km - b.km)
  for (const { place, km } of nearby) {
    const opening = place.hours && openingAfter(place.hours, when, now)
    if (opening) return { place, km, opening }
  }
  return undefined
}

// To the nearest 50 m, since it's a straight line and only a rough guide like the cards' (ADR-006)
const roughMetres = (km: number) => Math.max(50, Math.round(km * 20) * 50)

export interface AfterText {
  // The name on the link, cut short at a word when it's long, like "James Parker…"
  name: string
  // "ice cream" or "bubble tea", in the food colour on the card
  kind: string
  // "200 m · till 10 pm"
  detail: string
  // What VoiceOver reads for the link, the whole line as a sentence
  label: string
}

// Long enough for most names, like The Brass Monkey, and short enough for the line to fit on a phone.
// The cut is made here rather than with a CSS ellipsis, which leaves the rest of the name's box as a
// gap before the comma.
const LONGEST_NAME = 16

function shortName(name: string): string {
  if (name.length <= LONGEST_NAME) return name
  const lastSpace = name.lastIndexOf(' ', LONGEST_NAME)
  const kept =
    lastSpace > 0 ? name.slice(0, lastSpace) : name.slice(0, LONGEST_NAME)
  return `${kept.replace(/[\s&,:–-]+$/, '')}…`
}

// The card shows "After: Gelare, ice cream · 200 m · till 10 pm", with the name opening the same maps
// search a card does
export function describeAfter({ place, km, opening }: After): AfterText {
  // Thai keeps its capital
  const kind = place.cuisine ?? placeLabel(place).toLowerCase()
  const metres = roughMetres(km)
  return {
    name: shortName(place.name),
    kind,
    detail: `${metres} m · ${opening}`,
    label: `After this, ${place.name}, ${kind}, ${metres} metres, open ${opening}, in Google Maps`,
  }
}
