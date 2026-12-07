import type { EventType } from '../src/event.ts'

// Words in a name that say what kind of thing it is, for when the source's category doesn't. Whole
// words only, and in this order, so the more particular kind wins: a comedy festival is comedy, a
// jazz festival is music, a food festival is a festival, a sunset dinner cruise is a tour and a
// music quiz is a quiz.
const NAME_WORDS: [EventType, RegExp][] = [
  ['quiz', /\b(?:quiz(?:zes)?|trivia)\b/i],
  ['comedy', /\b(?:comedy|comedians?|stand-?up|improv)\b/i],
  ['film', /\b(?:films?|movies?|cinema|screenings?|flicks)\b/i],
  ['tour', /\b(?:tours?|cruises?)\b/i],
  ['market', /\b(?:markets?|bazaars?|swap meets?)\b/i],
  ['dance', /\b(?:dance|dancing|ballet)\b/i],
  [
    'live music',
    /\b(?:music|jazz|blues|concerts?|gigs?|bands?|orchestras?|symphony|choirs?|carols|carollers|singing|acoustic|drumming)\b/i,
  ],
  [
    'theatre',
    /\b(?:theatre|theater|musicals?|opera|pantomime|panto|cabaret|circus)\b/i,
  ],
  [
    'talk',
    /\b(?:talks?|lectures?|launch(?:es)?|panels?|forums?|in conversation|poetry|spoken word)\b/i,
  ],
  [
    'exhibition',
    /\b(?:exhibitions?|exhibits?|galler(?:y|ies)|artists?|sculptures?|installations?)\b/i,
  ],
  // Boxing Day is a day, not a bout
  [
    'sport',
    /\b(?:sports?|cricket|footy|football|afl|rugby|soccer|netball|basketball|tennis|golf|cycling|marathon|fun run|run|parkrun|races?|racing|swim(?:ming)?|triathlon|surfing|boxing(?!\s+day\b))\b/i,
  ],
  ['festival', /\b(?:festivals?|fiesta|mela|carnivals?|\w*fest)\b/i],
  ['kids', /\b(?:kids?|children|family|families|toddlers?|santa)\b/i],
  [
    'food',
    /\b(?:food|foodie|wine|beer|tasting|degustation|brunch|high tea|gourmet|feast)\b/i,
  ],
]

export function typeFromName(name: string): EventType | undefined {
  return NAME_WORDS.find(([, words]) => words.test(name))?.[0]
}

// What a source says an event is comes first, then its name. Last is what a source only hints at,
// a category that says what's there or who it's for rather than what it is, like the food and
// drink box on a City of Perth permit, which Fringe World ticks too. With none of them it stays
// unknown, and the card says nothing rather than guess (ADR-026).
export function eventType(
  name: string,
  said?: EventType,
  hinted?: EventType,
): EventType | undefined {
  return said ?? typeFromName(name) ?? hinted
}

// Everything a gig venue lists is a gig unless it says otherwise, since a band's "Australia Tour"
// or "Single Launch" isn't a tour or a talk. Only a quiz, comedy, a film or a market in the name
// beats that, like Mojos Pub Quiz (ADR-050).
const NOT_GIGS: EventType[] = ['quiz', 'comedy', 'film', 'market']

export function gigType(name: string, said?: EventType): EventType {
  const named = typeFromName(name)
  return said ?? (named && NOT_GIGS.includes(named) ? named : 'live music')
}
