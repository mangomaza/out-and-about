// Each day's openings as [open, close] in minutes from that day's midnight, Monday first. An
// evening that runs past midnight closes after 1440, so 5 pm to 2 am is [1020, 1560], and a place
// that's open all day has [0, 1440] (ADR-012).
export type WeeklyHours = [number, number][][]

const DAY = 1440
const WEEK = 7 * DAY
const SATURDAY = 5
const SUNDAY = 6

// Perth has no daylight saving, but the phone could be set to any timezone, so the clock comes
// from Intl rather than the phone's own
const perthClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Australia/Perth',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
})

// Minutes since Monday midnight, Perth time
export function perthWeekMinute(now: Date): number {
  const parts = Object.fromEntries(
    perthClock
      .formatToParts(now)
      .map(({ type, value }) => [type, Number(value)]),
  )
  const sundayFirst = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay()
  return ((sundayFirst + 6) % 7) * DAY + parts.hour * 60 + parts.minute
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
function clockTime(minutes: number): string {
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
