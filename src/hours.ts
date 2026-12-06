import { perthTime, WEEKDAYS } from './perth-time.ts'

// Each day's openings as [open, close] in minutes from that day's midnight, Monday first. An
// evening that runs past midnight closes after 1440, so 5 pm to 2 am is [1020, 1560], and a place
// that's open all day has [0, 1440] (ADR-012).
export type WeeklyHours = [number, number][][]

const DAY = 1440
const WEEK = 7 * DAY
const SATURDAY = 5
const SUNDAY = 6

// Minutes since Monday midnight, Perth time, whatever timezone the phone is in
export function perthWeekMinute(now: Date): number {
  const { weekday, hour, minute } = perthTime(now)
  return ((weekday + 6) % 7) * DAY + hour * 60 + minute
}

const openingsInWeek = (hours: WeeklyHours): [number, number][] =>
  hours.flatMap((openings, day) =>
    openings.map(([open, close]): [number, number] => [
      day * DAY + open,
      day * DAY + close,
    ]),
  )

// Minutes from this point to the end of the opening it falls in. Sunday's late openings run past
// the end of the week into Monday morning.
function minutesToClose(openings: [number, number][], at: number) {
  for (const [open, close] of openings) {
    for (const time of [at, at + WEEK]) {
      if (open <= time && time < close) return close - time
    }
  }
  return undefined
}

// How long it stays open from this minute of the week, or 0 when it's shut. When one opening ends
// as the next starts, like a 24 hour place at midnight, it carries on, up to a week.
export function minutesLeftOpen(hours: WeeklyHours, at: number): number {
  const openings = openingsInWeek(hours)
  let left = 0
  while (left < WEEK) {
    const more = minutesToClose(openings, (at + left) % WEEK)
    if (more === undefined) break
    left += more
  }
  return left
}

// "10 pm", "7:30 am", "midnight"
export function clockTime(minutes: number): string {
  const inDay = minutes % DAY
  if (inDay === 0) return 'midnight'
  const hour = Math.floor(inDay / 60)
  const minute = inDay % 60
  const shown = hour % 12 === 0 ? 12 : hour % 12
  const half = hour < 12 ? 'am' : 'pm'
  return minute === 0
    ? `${shown} ${half}`
    : `${shown}:${String(minute).padStart(2, '0')} ${half}`
}

export function describeClosing(
  hours: WeeklyHours,
  at: number,
): string | undefined {
  const left = minutesLeftOpen(hours, at)
  if (left === 0) return undefined
  if (left >= DAY) return 'open 24 hours'
  return `open till ${clockTime(at + left)}`
}

// When the next opening starts, in minutes from this Monday's midnight, so one early next week
// comes out past the end of this one
function nextOpening(hours: WeeklyHours, at: number): number | undefined {
  const starts = openingsInWeek(hours).map(
    ([open]) => at + ((open - at + WEEK) % WEEK),
  )
  return starts.length > 0 ? Math.min(...starts) : undefined
}

// "shut now, opens 7 am" when it opens later the same day, and "shut now, opens Tue 7 am" when
// it's another day. Only the Saved view ever shows a shut place (ADR-021).
export function describeShut(hours: WeeklyHours, at: number): string {
  const opens = nextOpening(hours, at)
  if (opens === undefined) return 'shut now'
  const day = Math.floor(opens / DAY)
  // These weeks start on Monday and WEEKDAYS starts on Sunday
  const dayName =
    day === Math.floor(at / DAY) ? '' : `${WEEKDAYS[(day + 1) % 7]} `
  return `shut now, opens ${dayName}${clockTime(opens)}`
}

// This week's Saturday and Sunday openings that still have at least the given minutes to go. Mon
// to Fri that's the coming weekend, and on a Sunday afternoon it's only what's left of it.
function weekendOpenings(hours: WeeklyHours, at: number, minutes: number) {
  return [SATURDAY, SUNDAY].map((day) =>
    hours[day].filter(([, close]) => day * DAY + close - at >= minutes),
  )
}

export function isOpenThisWeekend(
  hours: WeeklyHours,
  at: number,
  minutes: number,
): boolean {
  return weekendOpenings(hours, at, minutes).some(
    (openings) => openings.length > 0,
  )
}

const describeOpenings = (openings: [number, number][]) =>
  openings
    .map(([open, close]) =>
      open === 0 && close === DAY
        ? 'all day'
        : `${clockTime(open)} to ${clockTime(close)}`,
    )
    .join(' and ')

// "Sat 8 am to 4 pm", "Sat and Sun 7 am to 2 pm" or "Sat 8 am to 4 pm, Sun 9 am to 1 pm"
export function describeWeekend(
  hours: WeeklyHours,
  at: number,
  minutes: number,
): string | undefined {
  const [saturday, sunday] = weekendOpenings(hours, at, minutes).map(
    describeOpenings,
  )
  if (saturday && sunday) {
    return saturday === sunday
      ? `Sat and Sun ${saturday}`
      : `Sat ${saturday}, Sun ${sunday}`
  }
  if (saturday) return `Sat ${saturday}`
  if (sunday) return `Sun ${sunday}`
  return undefined
}
