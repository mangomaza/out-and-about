import { similarNames } from './events.ts'
import { decodeEntities } from './fremantle.ts'
import {
  type Company,
  type Listing,
  type QuizNight,
  clockOf,
  monthlyOf,
  quizSource,
  weekdayOf,
} from './trivia.ts'
import type { Place, Suburb } from '../src/place.ts'

// Dux Nuts runs pub trivia around Perth. Its venues page is WordPress HTML with every venue under
// its night, each with its address, how often, when to register and when the quiz starts, and its
// what's on page has the themed specials, each on a date (ADR-051).
export const VENUES_URL = 'https://duxnuts.com.au/venues/'
export const WHATS_ON_URL = 'https://duxnuts.com.au/whats-on/'

const COMPANY: Company = {
  id: 'dux-nuts',
  name: 'Dux Nuts',
  credit: 'Quiz nights from Dux Nuts',
}

// A day's heading, like "monday quiz locations", or a venue's box, with its post id
const HEADING_OR_VENUE =
  /<h3 class="elementor-heading-title[^"]*">\s*(\w+) quiz locations\s*<\/h3>|e-loop-item-(\d+)/g
const NAME = /<h3 class="elementor-heading-title[^"]*">([\s\S]*?)<\/h3>/
const ADDRESS =
  /elementor-widget-text-editor"[^>]*>\s*<div class="elementor-widget-container">([\s\S]*?)<\/div>/
const LIST_TEXT = /<span class="elementor-icon-list-text">([\s\S]*?)<\/span>/g
const SPECIAL = /<article id="post-(\d+)"[\s\S]*?(?=<article |$)/g
const SPECIAL_DAY = /<strong>\s*\w{3} (\d{1,2}) (\w{3}) (\d{4})\s*<\/strong>/

// "On break for summer", "Back later 2026." or a name like "The Brisbane Hotel – Closed for
// Renovations"
export const ON_BREAK =
  /\b(?:on break|closed|back (?:later|soon|in)|returns?|hiatus|paused|cancell?ed)\b/i
const EVERY = /^every (\w+day)$/i
const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
]

const textOf = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

// The part of the address before its state, like "Perth CBD" in "Shafto Lane, 397 Murray Street,
// Perth CBD WA 6000" or "BICTON" in "1 Point Walter Road, BICTON Western Australia"
export function suburbPart(address: string): string {
  const beforeState = address.split(
    /\s(?:WA|Western Australia|VIC|NSW|QLD|SA|TAS|NT|ACT)\b/,
  )[0]
  const parts = beforeState
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  return parts.at(-1) ?? ''
}

interface Venues {
  nights: QuizNight[]
  onBreak: string[]
  notWeekly: string[]
}

export function readVenues(html: string): Venues {
  const listing: Venues = { nights: [], onBreak: [], notWeekly: [] }
  const marks = [...html.matchAll(HEADING_OR_VENUE)]
  let weekday: number | undefined
  marks.forEach((mark, index) => {
    if (mark[1]) {
      weekday = weekdayOf(mark[1])
      return
    }
    const box = html.slice(mark.index, marks[index + 1]?.index)
    const venue = textOf(NAME.exec(box)?.[1] ?? '')
    if (!venue || weekday === undefined) return
    const [often = '', , starts = ''] = [...box.matchAll(LIST_TEXT)].map(
      ([, text]) => textOf(text),
    )
    const time = clockOf(starts)
    const every = EVERY.exec(often)
    const monthly = monthlyOf(often)
    const listedWeekday = monthly?.weekday ?? weekdayOf(every?.[1] ?? '')
    if (ON_BREAK.test(`${venue} ${often}`)) {
      listing.onBreak.push(`${venue} (${often})`)
    } else if (listedWeekday !== weekday || !time) {
      listing.notWeekly.push(`${venue} (${often})`)
    } else {
      listing.nights.push({
        key: mark[2],
        venue,
        suburb: suburbPart(textOf(ADDRESS.exec(box)?.[1] ?? '')),
        weekday,
        ...(monthly && { week: monthly.week }),
        time,
        // Its home page says every weekly quiz night in Perth is free to play
        price: 'free',
        url: VENUES_URL,
      })
    }
  })
  return listing
}

export interface Special {
  key: string
  name: string
  venue: string
  on: string
  time: string
  isFree: boolean
}

// The specials on the first page of what's on, newest first, with the venue by the short name the
// page gives it, like The Waverley for The Waverley Brewhouse
export function readSpecials(html: string): Special[] {
  return [...html.matchAll(SPECIAL)].flatMap(([card, key]) => {
    const name = textOf(NAME.exec(card)?.[1] ?? '')
    const day = SPECIAL_DAY.exec(card)
    const [venue = '', , starts = ''] = [...card.matchAll(LIST_TEXT)].map(
      ([, text]) => textOf(text),
    )
    const time = clockOf(starts)
    const month = MONTHS.indexOf(day?.[2].toLowerCase() ?? '') + 1
    if (!name || !day || !venue || !time || month === 0) return []
    const on = `${day[3]}-${String(month).padStart(2, '0')}-${day[1].padStart(2, '0')}`
    // The blurbs mention prizes, like "$250 for 1st Place", so only the page's own line counts
    const isFree = /this is a free event/i.test(textOf(card))
    return [{ key, name, venue, on, time, isFree }]
  })
}

// Music bingo is on the same page, and isn't a quiz
const IS_A_QUIZ = /\b(?:quiz\w*|trivia)\b/i

// A special at one of the weekly venues becomes a one-off night there, and on the venue's own
// night it takes that week's place, so the Stirling Arms' Christmas quiz isn't there twice
export function withSpecials(
  nights: QuizNight[],
  specials: Special[],
): QuizNight[] {
  const oneOffs = specials.flatMap((special) => {
    const at = nights.filter(
      (night) =>
        night.week === undefined && similarNames(night.venue, special.venue),
    )
    if (!IS_A_QUIZ.test(special.name) || at.length !== 1) return []
    const [weekly] = at
    const weekday = new Date(`${special.on}T12:00:00Z`).getUTCDay()
    if (weekday === weekly.weekday) {
      weekly.except = [...(weekly.except ?? []), special.on]
    }
    return [
      {
        ...weekly,
        key: special.key,
        weekday: undefined,
        except: undefined,
        on: special.on,
        time: special.time,
        name: special.name,
        price: special.isFree ? ('free' as const) : weekly.price,
        url: WHATS_ON_URL,
      },
    ]
  })
  return [...nights, ...oneOffs]
}

export function readDuxNuts([venuesPage, whatsOnPage]: string[]): Listing {
  const venues = readVenues(venuesPage)
  if (venues.nights.length === 0) {
    throw new Error('sent a venues page with no quiz nights on it')
  }
  const nights = venues.nights.map((night) => ({ ...night }))
  return { ...venues, nights: withSpecials(nights, readSpecials(whatsOnPage)) }
}

export const duxNuts = (
  options: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
    suburbs?: Suburb[]
    now?: Date
  } = {},
) => quizSource(COMPANY, [VENUES_URL, WHATS_ON_URL], readDuxNuts, options)
