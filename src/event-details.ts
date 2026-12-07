import { EVENT_TYPES, type Event } from './event.ts'
import { describeDistance, isHere } from './pick-details.ts'
import {
  clockLabel,
  DAY_MS,
  perthTime,
  startOfPerthDay,
  WEEKDAYS,
} from './perth-time.ts'
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function dollars(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}

const capitalised = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

// "Live music" or "Kids", or just Event with no type. A type from a newer events.json
// that this copy of the app doesn't know yet is Event too.
export function typeLabel({ type }: Event): string {
  return type && EVENT_TYPES.includes(type) ? capitalised(type) : 'Event'
}

// The card's label carries the type and price, like "Live music · from $25" or "Event · Free",
// and not sure says nothing rather than guess
export function eventLabel(event: Event): string {
  const { price, priceFrom } = event
  const type = typeLabel(event)
  if (price === 'free') return `${type} · Free`
  if (price === 'paid') {
    return priceFrom === undefined
      ? `${type} · Paid`
      : `${type} · from ${dollars(priceFrom)}`
  }
  return type
}

// 0 for later today, 1 for tomorrow, by Perth's calendar
export function daysAheadOf(at: Date, now: Date): number {
  return Math.round(
    (startOfPerthDay(at).getTime() - startOfPerthDay(now).getTime()) / DAY_MS,
  )
}

// A weekday is enough inside a week. Further out it gets the date, so it can't be read as this week's.
export function dayLabel(at: Date, daysAhead: number): string {
  const { weekday, day, month } = perthTime(at)
  return daysAhead < 7
    ? WEEKDAYS[weekday]
    : `${WEEKDAYS[weekday]} ${day} ${MONTHS[month - 1]}`
}

// "2027-01-31" is 31 Jan. It's a calendar day, so there's no timezone to get wrong.
function tillLabel(day: string): string {
  const [, month, date] = day.split('-').map(Number)
  return `on till ${date} ${MONTHS[month - 1]}`
}

// Some sources end the day at 11:59 pm and some at 12 am, and both mean midnight
function finishLabel(end: Date): string {
  const { hour, minute } = perthTime(end)
  const isMidnight =
    (hour === 23 && minute === 59) || (hour === 0 && minute === 0)
  return isMidnight ? 'midnight' : clockLabel(end)
}

// Once it's started, when it finishes is what's worth knowing, like a place's closing time
function runningLabel(event: Event, now: Date): string {
  if (event.allDay) return 'today'
  if (event.endGuessed) return `started ${clockLabel(new Date(event.start))}`
  const end = new Date(event.end)
  return end.getTime() - now.getTime() < DAY_MS
    ? `on till ${finishLabel(end)}`
    : 'on now'
}

function whenLabel(event: Event, now: Date): string {
  if (event.onUntil) return tillLabel(event.onUntil)
  const start = new Date(event.start)
  if (start <= now) return runningLabel(event, now)
  const daysAhead = daysAheadOf(start, now)
  if (event.allDay) return dayLabel(start, daysAhead)
  if (daysAhead === 0) return clockLabel(start)
  return `${dayLabel(start, daysAhead)} ${clockLabel(start)}`
}

// "7:30 pm · Victoria Gardens · 1.4 km", "Sat 10 am", "On till 9 pm", "Started 7 pm" (when the end is
// only a guess) or "On till 31 Jan", all in Perth
// time, and "here" for the distance once you're at it. The price goes in the label instead.
export function describeEvent(event: Event, km: number, now: Date): string {
  const distance = isHere(km) ? 'here' : describeDistance(km)
  return [capitalised(whenLabel(event, now)), event.venue, distance]
    .filter(Boolean)
    .join(' · ')
}
