import opening_hours from 'opening_hours'
import type { WeeklyHours } from '../src/hours.ts'
import type { Kind, Place } from '../src/place.ts'
import { NEEDS_HOURS } from './places.ts'

// opening_hours.js needs a country and state for PH rules, and it knows WA's public holidays
const PERTH = {
  lat: '-31.95',
  lon: '115.86',
  address: { country_code: 'au', state: 'Western Australia' },
}

const DAY = 1440

type Opening = [number, number]

const dayAfter = (day: Date, count = 1) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate() + count)

const clock = (time: Date) => time.getHours() * 60 + time.getMinutes()

// Each interval's piece of one day, in minutes from its midnight
function openingsOn(day: Date, intervals: [Date, Date][]): Opening[] {
  const end = dayAfter(day)
  return intervals
    .filter(([from, to]) => from < end && to > day)
    .map(([from, to]) => [
      from <= day ? 0 : clock(from),
      to >= end ? DAY : clock(to),
    ])
}

// An evening that runs past midnight splits into the evening and the small hours of the next day,
// and the small hours go back onto the evening, so 5 pm to 2 am is [1020, 1560]. Not after a day
// that's open all day, though, or a 24 hour place would pile up onto one day.
function joinPastMidnight(days: Opening[][]): Opening[][] {
  const joined = days.map((openings) =>
    openings.map(([open, close]): Opening => [open, close]),
  )
  for (let day = 1; day < joined.length; day++) {
    const evening = joined[day - 1].find(
      ([open, close]) => open > 0 && close === DAY,
    )
    const smallHours = joined[day].find(
      ([open, close]) => open === 0 && close < DAY,
    )
    if (evening && smallHours) {
      evening[1] += smallHours[1]
      joined[day] = joined[day].filter((opening) => opening !== smallHours)
    }
  }
  return joined
}

// The week from today, as the app uses it, Monday first. Dates matter for rules like "Dec-Feb" or
// "PH off", so each weekday gets the hours of the date it falls on in the next 7 days. Undefined
// when opening_hours.js can't read it (ADR-012).
export function weeklyHours(
  value: string,
  today: Date,
): WeeklyHours | undefined {
  let hours: opening_hours
  try {
    hours = new opening_hours(value, PERTH)
  } catch {
    return undefined
  }

  // From the day before to the day after, so the evenings at both ends join up with their small
  // hours
  const start = dayAfter(today, -1)
  const days = Array.from({ length: 9 }, (_, index) => dayAfter(start, index))
  // An open end ("from 11 am") comes back as unknown with a guessed closing time, and a guess is
  // how a shut café ends up on screen
  const known = hours
    .getOpenIntervals(start, dayAfter(start, 9))
    .filter(([, , unknown]) => !unknown)
    .map(([from, to]): [Date, Date] => [from, to])
  const thisWeek = joinPastMidnight(
    days.map((day) => openingsOn(day, known)),
  ).slice(1, 8)

  const week: WeeklyHours = [[], [], [], [], [], [], []]
  thisWeek.forEach((openings, index) => {
    week[(days[index + 1].getDay() + 6) % 7] = openings
  })
  return week
}

export const isNeverOpen = (hours: WeeklyHours) =>
  hours.every((openings) => openings.length === 0)

// Nothing the app lists is really open around the clock in Perth, so 24/7 on a café or a gallery is
// a tagging slip, and it was putting a Waterford gallery on screen at 9 pm from Fremantle. So is a
// day with no times, like a market tagged "Sa,Su", which would be on at 3 am (ADR-034).
export const isOpenRoundTheClock = (hours: WeeklyHours) =>
  hours.some((openings) =>
    openings.some(([open, close]) => open === 0 && close >= DAY),
  )

// Restaurants only show for dinner, so one that always shuts by 6 pm, a breakfast and lunch place,
// would hardly ever show (ADR-034)
const EVENING = 18 * 60
const isLunchOnly = (place: Place, hours: WeeklyHours) =>
  place.kind === 'restaurant' &&
  hours.every((openings) => openings.every(([, close]) => close <= EVENING))

// A market that's on every day of the week is a food hall or a row of shops, like the Food Hall
// mapped as one in Canning Vale on 7 Dec (ADR-034)
const isEveryDay = (place: Place, hours: WeeklyHours) =>
  place.kind === 'market' && hours.every((openings) => openings.length > 0)

// Free only counts a museum or gallery tagged fee=no, and never a café, ice cream shop, bar,
// restaurant, market or zoo
const CAN_BE_FREE: Kind[] = ['museum', 'gallery']

// Turns the opening_hours tag into the week the app checks against, from today, and drops a place
// whose hours can't be read, that's shut all week or that says it never shuts (ADR-012), and a
// restaurant that's never open for dinner or a market that's on every day (ADR-034)
function withHours(place: Place, today: Date): Place | undefined {
  if (!NEEDS_HOURS.includes(place.kind)) return place
  const hours = place.openingHours
    ? weeklyHours(place.openingHours, today)
    : undefined
  if (!hours || isNeverOpen(hours) || isOpenRoundTheClock(hours))
    return undefined
  if (isLunchOnly(place, hours) || isEveryDay(place, hours)) return undefined
  const free = CAN_BE_FREE.includes(place.kind) && place.fee === 'no'
  return free ? { ...place, hours, free } : { ...place, hours }
}

// The deploy runs this before the trim. It lives here, not in places.ts, because the pull job
// imports places.ts and never installs npm packages, so it can't load opening_hours.js.
export function placesWithHours(places: Place[], today: Date): Place[] {
  return places.flatMap((place) => withHours(place, today) ?? [])
}
