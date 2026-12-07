import type { Place, Suburb } from '../src/place.ts'
import { priceOf } from './councils.ts'
import { decodeEntities } from './fremantle.ts'
import {
  type Company,
  type Listing,
  clockOf,
  quizSource,
  weekdayOf,
} from './trivia.ts'

// Quiz Meisters' WA list is Webflow HTML with a card per venue, each with its suburb and its
// trivia night and time. The page also has a schema.org block, but that's out of date, with venues
// the cards have dropped, so the cards are what count. The site's behind Cloudflare, and if it
// starts turning the deploy away the source fails and ships nothing, with a warning (ADR-051).
const SITE = 'https://www.quizmeisters.com'
export const LIST_URL = `${SITE}/find-a-show/wa`

const COMPANY: Company = {
  id: 'quizmeisters',
  name: 'Quiz Meisters',
  credit: 'Quiz nights from Quiz Meisters',
}

const CARD =
  /<a href="(\/venues\/[^"]+)" class="venue-thumbnail-link[\s\S]*?<\/a>/g
const NAME = /<div class="h4">([\s\S]*?)<\/div>/
const SUBURB = /<div class="venue-thumbnail-suburb">([\s\S]*?)<\/div>/
// The trivia block, which Webflow hides with w-condition-invisible when a venue has none
const TRIVIA =
  /<div class="venue-thumbnail-trivia-time-block( w-condition-invisible)?">[\s\S]*?<div class="venue-thumbnail-day[^"]*">([\s\S]*?)<\/div><div[^>]*>([\s\S]*?)<\/div>/
// The badges on the photo, each hidden with w-condition-invisible unless it applies. "TRIVIA ON
// BREAK" is one, and a group with a label for each show that's off is another.
const ON_BREAK =
  /<div class="venue-status suspended">(?:<div class="thumbnail-start-text">([^<]*trivia[^<]*)<\/div>|<div class="div-block-6"><div class="text-block-10">(trivia)<\/div>)/i
// "Trivia starts" or "Trivia returns" with a date
const COMING_BACK = /<div class="venue-status trivia">([\s\S]*?)<\/div><\/div>/
const HIDDEN = /<div class="[^"]*w-condition-invisible[^"]*">[^<]*<\/div>/g
const TITLE = /<title>([^<]*)<\/title>/

const textOf = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

// "Trivia starts December 15, 2026" or "Trivia returns January 6, 2027" as its day
function backFrom(text: string): string | undefined {
  const date = /(\w+ \d{1,2}, \d{4})/.exec(text)?.[1]
  const at = date ? new Date(`${date} 12:00 UTC`) : undefined
  return at && !Number.isNaN(at.getTime())
    ? at.toISOString().slice(0, 10)
    : undefined
}

export function readQuizmeisters([html]: string[]): Listing {
  const cards = [...html.matchAll(CARD)]
  // A Cloudflare check page has no cards, and nor does anything else that isn't the list
  if (cards.length === 0) {
    throw new Error(
      "sent a page with no venues on it, maybe Cloudflare's check",
    )
  }
  // The page's title is "WA Free Trivia Shows"
  const { price } = priceOf(TITLE.exec(html)?.[1] ?? '')
  const listing: Listing = { nights: [], onBreak: [], notWeekly: [] }
  for (const [card, path] of cards) {
    const venue = textOf(NAME.exec(card)?.[1] ?? '')
    const trivia = TRIVIA.exec(card)
    if (!venue || !trivia || trivia[1]) continue
    const weekday = weekdayOf(textOf(trivia[2]))
    const time = clockOf(textOf(trivia[3]))
    const onBreak = ON_BREAK.exec(card)
    if (onBreak) {
      listing.onBreak.push(`${venue} (${textOf(onBreak[1] ?? 'Trivia off')})`)
      continue
    }
    if (weekday === undefined || !time) {
      listing.notWeekly.push(`${venue} (${textOf(trivia[2])})`)
      continue
    }
    const back = COMING_BACK.exec(card)?.[1]
    const from = back && backFrom(textOf(back.replace(HIDDEN, '')))
    listing.nights.push({
      key: path.split('/').pop() ?? venue,
      venue,
      suburb: textOf(SUBURB.exec(card)?.[1] ?? ''),
      weekday,
      ...(from && { from }),
      time,
      price,
      url: new URL(path, SITE).href,
    })
  }
  return listing
}

export const quizmeisters = (
  options: {
    pauseMs?: number
    log?: (line: string) => void
    places?: Place[]
    suburbs?: Suburb[]
    now?: Date
  } = {},
) => quizSource(COMPANY, [LIST_URL], readQuizmeisters, options)
