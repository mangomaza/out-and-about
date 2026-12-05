import type { Event } from './event.ts'
import { describeDistance } from './pick-details.ts'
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

// The card's label carries the price, like "Event · Free" or "Event · from $25", and not sure says
// nothing rather than guess
export function eventLabel({ price, priceFrom }: Event): string {
  if (price === 'free') return 'Event · Free'
  if (price === 'paid') {
    return priceFrom === undefined
      ? 'Event · Paid'
      : `Event · from ${dollars(priceFrom)}`
  }
  return 'Event'
}

// A weekday is enough inside a week. Further out it gets the date, so it can't be read as this week's.
function dayLabel(at: Date, daysAhead: number): string {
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

function whenLabel(event: Event, now: Date): string {
  if (event.onUntil) return tillLabel(event.onUntil)
  const start = new Date(event.start)
  if (start <= now) return event.allDay ? 'today' : 'on now'
  const daysAhead = Math.round(
    (startOfPerthDay(start).getTime() - startOfPerthDay(now).getTime()) /
      DAY_MS,
  )
  if (event.allDay) return dayLabel(start, daysAhead)
  if (daysAhead === 0) return clockLabel(start)
  return `${dayLabel(start, daysAhead)} ${clockLabel(start)}`
}

// "7:30 pm · Victoria Gardens · 1.4 km", "Sat 10 am", "On now" or "On till 31 Jan", all in Perth
// time. The price goes in the label instead.
export function describeEvent(event: Event, km: number, now: Date): string {
  const when = whenLabel(event, now)
  return [
    when.charAt(0).toUpperCase() + when.slice(1),
    event.venue,
    describeDistance(km),
  ]
    .filter(Boolean)
    .join(' · ')
}
