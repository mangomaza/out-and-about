import type { Event } from './event.ts'
import { DAY_MS, perthTime, startOfPerthDay } from './perth-time.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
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

// Not sure says nothing rather than guess
function priceLabel({ price, priceFrom }: Event): string | undefined {
  if (price === 'free') return 'Free'
  if (price === 'paid') {
    return priceFrom === undefined ? 'Paid' : `from ${dollars(priceFrom)}`
  }
  return undefined
}

// 7:30 pm, or 10 am on the hour
function clockLabel(at: Date): string {
  const { hour, minute } = perthTime(at)
  const suffix = hour < 12 ? 'am' : 'pm'
  const hour12 = hour % 12 || 12
  return minute === 0
    ? `${hour12} ${suffix}`
    : `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`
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

// "Free · 7:30 pm", "Sat 10 am", "from $25 · Sat 8 pm" or "On till 31 Jan", all in Perth time
export function describeEvent(event: Event, now: Date): string {
  const price = priceLabel(event)
  const when = whenLabel(event, now)
  if (price) return `${price} · ${when}`
  return when.charAt(0).toUpperCase() + when.slice(1)
}
