// Every time rule runs on Perth's clock, whatever timezone the phone or the Actions runner is in
const PERTH = 'Australia/Perth'

// Perth has had no daylight saving since 2009, so a day is always 24 hours
export const DAY_MS = 24 * 60 * 60 * 1000

export interface PerthTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  // 0 is Sunday, like Date's getDay
  weekday: number
}

const partsFormat = new Intl.DateTimeFormat('en-AU', {
  timeZone: PERTH,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
})

export function perthTime(at: Date): PerthTime {
  const parts = Object.fromEntries(
    partsFormat
      .formatToParts(at)
      .map(({ type, value }) => [type, Number(value)]),
  )
  const { year, month, day, hour, minute, second } = parts
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return { year, month, day, hour, minute, second, weekday }
}

// How far Perth's clock is ahead of UTC at that moment, from Intl rather than a hard-coded 8 hours
function offsetMs(at: Date): number {
  const { year, month, day, hour, minute, second } = perthTime(at)
  const wholeSeconds = Math.floor(at.getTime() / 1000) * 1000
  return Date.UTC(year, month - 1, day, hour, minute, second) - wholeSeconds
}

// Midnight at the start of a Perth calendar day
export function perthMidnight(year: number, month: number, day: number): Date {
  const utcMidnight = Date.UTC(year, month - 1, day)
  return new Date(utcMidnight - offsetMs(new Date(utcMidnight)))
}

export function startOfPerthDay(at: Date): Date {
  const { year, month, day } = perthTime(at)
  return perthMidnight(year, month, day)
}

export function addDays(at: Date, days: number): Date {
  return new Date(at.getTime() + days * DAY_MS)
}

const twoDigits = (value: number) => String(value).padStart(2, '0')

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// 7:30 pm, or 10 am on the hour
export function clockLabel(at: Date): string {
  const { hour, minute } = perthTime(at)
  const suffix = hour < 12 ? 'am' : 'pm'
  const hour12 = hour % 12 || 12
  return minute === 0
    ? `${hour12} ${suffix}`
    : `${hour12}:${twoDigits(minute)} ${suffix}`
}

// 2026-12-12T19:30:00+08:00, so events.json reads in Perth time
export function toPerthIso(at: Date): string {
  const { year, month, day, hour, minute, second } = perthTime(at)
  const offsetMinutes = Math.round(offsetMs(at) / 60_000)
  const sign = offsetMinutes < 0 ? '-' : '+'
  const offset = `${sign}${twoDigits(Math.floor(Math.abs(offsetMinutes) / 60))}:${twoDigits(Math.abs(offsetMinutes) % 60)}`
  return `${year}-${twoDigits(month)}-${twoDigits(day)}T${twoDigits(hour)}:${twoDigits(minute)}:${twoDigits(second)}${offset}`
}
