import type { Price } from '../src/event.ts'
import type { Place, Suburb } from '../src/place.ts'
import { decodeEntities } from './fremantle.ts'
import {
  type Company,
  type Listing,
  clockOf,
  monthlyOf,
  quizSource,
  weekdayOf,
} from './trivia.ts'

// Bamboozled Quizmasters' find a quiz page is Squarespace HTML, a section per venue under a
// banner for each night. Each section has the venue's name as a heading, and its address, how
// often and the start in a text block, which comes first in the page even though it shows second.
// Its robots.txt shuts out Squarespace's ?format=json, so it's the HTML or nothing (ADR-051).
export const LIST_URL = 'https://www.bamboozledquizmasters.com.au/find-a-quiz'

const COMPANY: Company = {
  id: 'bamboozled',
  name: 'Bamboozled Quizmasters',
  credit: 'Quiz nights from Bamboozled Quizmasters',
}

const SECTION =
  /<div class="fluid-engine [^"]*">[\s\S]*?(?=<div class="fluid-engine |$)/g
const BANNER = /data-marquee-items="[^"]*?(\w+DAY)/
const HEADING = /<h2[^>]*>([\s\S]*?)<\/h2>/
const ADDRESS = /<strong>([\s\S]*?)<\/strong>/
// "Every Monday @ 7pm" or "Weekly @ 7.30pm". Monthly schedules go through monthlyOf.
// "Fortnightly @ 7pm" still stays out because it doesn't say which weeks (ADR-051).
const WEEKLY = /^(?:every \w+day|weekly)\s*@/i
const WHEN = /([^>]*@[^<]*)/

const textOf = (html: string) =>
  decodeEntities(html.replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*(?:,\s*)*/g, ', ')
    .replace(/^,\s*|,\s*$/g, '')
    .trim()

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function readBamboozled([html]: string[]): Listing {
  const listing: Listing = { nights: [], onBreak: [], notWeekly: [] }
  let price: Price = 'unknown'
  let weekday: number | undefined
  for (const [section] of html.matchAll(SECTION)) {
    const banner = BANNER.exec(section)
    if (banner) {
      weekday = weekdayOf(banner[1])
      continue
    }
    // "All quizzes are free to play" at the top
    if (/\bfree to play\b/i.test(section)) price = 'free'
    const address = ADDRESS.exec(section)
    if (!address) continue
    const after = section.slice(address.index + address[0].length)
    const when = textOf(WHEN.exec(after)?.[1] ?? '')
    const [schedule, start = ''] = when.split('@')
    const monthly = monthlyOf(schedule)
    const time = clockOf(start)
    const venue = textOf(HEADING.exec(section)?.[1] ?? '')
    if (!venue || weekday === undefined) continue
    if (!time || !(monthly ? monthly.weekday === weekday : WEEKLY.test(when))) {
      listing.notWeekly.push(`${venue} (${when})`)
      continue
    }
    listing.nights.push({
      key: slugOf(venue),
      venue,
      suburb: textOf(address[1]).split(',').pop()?.trim() ?? '',
      weekday,
      ...(monthly && { week: monthly.week }),
      time,
      price,
      url: LIST_URL,
    })
  }
  if (listing.nights.length === 0) {
    throw new Error('sent a page with no quiz nights on it')
  }
  return listing
}

export const bamboozled = (
  options: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
    suburbs?: Suburb[]
    now?: Date
  } = {},
) => quizSource(COMPANY, [LIST_URL], readBamboozled, options)
