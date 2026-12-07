import { DAY_MS, perthMidnight } from '../src/perth-time.ts'

// The days and clock times the venues of ADR-050 write in words, like "12, 13, 18 - 24 December",
// "Friday 11 December, 6:45pm" or "11.00am, 2.30pm, & 7.00pm", none of which has a machine date

const MINUTE_MS = 60 * 1000
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

// Like 6:45pm, 11.00am or 10am
const CLOCK = /\b(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?m\b/gi

// Each time in the text as minutes after midnight, in the order they're written
export function clockTimes(text: string): number[] {
  return [...text.matchAll(CLOCK)].map(([, hour, minute = '0', half]) => {
    const pm = half.toLowerCase() === 'p'
    return ((Number(hour) % 12) + (pm ? 12 : 0)) * 60 + Number(minute)
  })
}

// A clock time on a Perth day, like 18:45 on 2026-12-11
export function perthAt(day: string, minutes: number): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(
    perthMidnight(year, month, date).getTime() + minutes * MINUTE_MS,
  )
}

const isoDay = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month - 1, date)).toISOString().slice(0, 10)

// A list only has what's coming, so a day with no year is this year's unless that's more than two
// months gone, which makes "Friday 8 January" next year's when it's read in December
function dayOf(month: number, date: number, today: string, year?: number) {
  if (year) return isoDay(year, month, date)
  const thisYear = Number(today.slice(0, 4))
  const day = isoDay(thisYear, month, date)
  const longGone = Date.parse(today) - Date.parse(day) > 60 * DAY_MS
  return longGone ? isoDay(thisYear + 1, month, date) : day
}

const MONTH = MONTHS.join('|')
// Days of the month, alone or in runs, then the month and maybe the year, like "18, 19, 22 & 23
// December" or "12, 13, 18 - 24 December", once any weekday names are out of the way
const DAYS = new RegExp(
  `((?:\\d{1,2}\\s*(?:,|&|and|-|–|to)?\\s*)+)\\b(${MONTH})\\b(?:\\s+(\\d{4}))?`,
  'gi',
)
const RUN = /^(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})$/
// Like "Every Saturday in January"
const EVERY = new RegExp(
  `\\bevery\\s+(${WEEKDAY_NAMES.join('|')})s?\\s+in\\s+(${MONTH})\\b(?:\\s+(\\d{4}))?`,
  'i',
)
const WEEKDAY = new RegExp(`\\b(?:${WEEKDAY_NAMES.join('|')})\\b,?`, 'gi')

function everyWeekday(match: RegExpExecArray, today: string): string[] {
  const weekday = WEEKDAY_NAMES.indexOf(match[1].toLowerCase())
  const month = MONTHS.indexOf(match[2].toLowerCase()) + 1
  const first = dayOf(month, 1, today, Number(match[3]) || undefined)
  const days: string[] = []
  for (let date = Date.parse(first); ; date += DAY_MS) {
    const day = new Date(date)
    if (day.getUTCMonth() + 1 !== month) return days
    if (day.getUTCDay() === weekday) days.push(day.toISOString().slice(0, 10))
  }
}

// Every day the text names, in the order it names them, as YYYY-MM-DD on Perth's calendar
export function daysIn(text: string, today: string): string[] {
  const every = EVERY.exec(text)
  if (every) return everyWeekday(every, today)
  return [...text.replace(WEEKDAY, ' ').matchAll(DAYS)].flatMap(
    ([, numbers, monthName, year]) => {
      const month = MONTHS.indexOf(monthName.toLowerCase()) + 1
      return numbers
        .split(/,|&|\band\b/)
        .map((part) => part.trim())
        .filter(Boolean)
        .flatMap((part) => {
          const run = RUN.exec(part)
          const [from, to] = run
            ? [Number(run[1]), Number(run[2])]
            : [Number(part), Number(part)]
          return Array.from({ length: Math.max(to - from + 1, 0) }, (_, step) =>
            dayOf(month, from + step, today, Number(year) || undefined),
          )
        })
    },
  )
}
