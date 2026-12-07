import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import { inMood, isForKids, type Mood } from './mood.ts'
import type { Kind, Place } from './place.ts'
import { roundsOf } from './ranking.ts'

const here = { lat: -31.95, lon: 115.86 }

// Straight north of here, since 0.009 degrees of latitude is about 1 km
const place = (kind: Kind, km: number, extra: Partial<Place> = {}): Place => ({
  id: `${kind}-${km}`,
  kind,
  name: `${kind} ${km} km away`,
  lat: here.lat + km * 0.009,
  lon: here.lon,
  ...extra,
})

const event = (name: string, km: number): Event => ({
  id: `eventfinda:${name}`,
  kind: 'event',
  name,
  start: '2026-12-12T10:00:00+08:00',
  end: '2026-12-12T14:00:00+08:00',
  allDay: false,
  venue: 'Forrest Place',
  lat: here.lat + km * 0.009,
  lon: here.lon,
  price: 'free',
  source: 'eventfinda',
  credit: 'Powered by Eventfinda',
})

const playground = place('park', 0.2, { facilities: ['playground', 'toilets'] })
const plainPark = place('park', 0.25, { facilities: ['toilets'] })
const walk = place('walk', 0.3)
const lookout = place('lookout', 0.35)
const beach = place('beach', 0.4)
const cafe = place('cafe', 0.45)
const iceCream = place('dessert', 0.5)
const bar = place('bar', 0.55)
const museum = place('museum', 0.6)
const gallery = place('gallery', 0.65)
const kidsDisco = event("Kids' Christmas Disco", 0.7)
const familyDay = event('Family Fun Day at the Foreshore', 0.75)
const storytime = event("Children's Storytime", 0.8)
const comedy = event('The Speakeasy Comedy Club', 0.85)
const everything = [
  playground,
  plainPark,
  walk,
  lookout,
  beach,
  cafe,
  iceCream,
  bar,
  museum,
  gallery,
  kidsDisco,
  familyDay,
  storytime,
  comedy,
]

const only = (mood: Mood, withKids = false) =>
  inMood(everything, { mood, withKids })

describe('inMood', () => {
  it('keeps everything for All', () => {
    expect(only('all')).toEqual(everything)
  })

  it('keeps the outdoor kinds for Fresh air', () => {
    expect(only('fresh air')).toEqual([
      playground,
      plainPark,
      walk,
      lookout,
      beach,
    ])
  })

  it('keeps one kind each for Coffee, Sweet treat and A drink', () => {
    expect(only('coffee')).toEqual([cafe])
    expect(only('sweet treat')).toEqual([iceCream])
    expect(only('drink')).toEqual([bar])
  })

  it('keeps museums and galleries for Culture', () => {
    expect(only('culture')).toEqual([museum, gallery])
  })

  it("keeps the events for What's on", () => {
    expect(only('whats on')).toEqual([kidsDisco, familyDay, storytime, comedy])
  })
})

describe('With kids', () => {
  it('keeps parks with a playground, beaches, ice cream, museums and events for kids', () => {
    expect(only('all', true)).toEqual([
      playground,
      beach,
      iceCream,
      museum,
      kidsDisco,
      familyDay,
      storytime,
    ])
  })

  it('keeps every sort of sweet treat for kids, bubble tea and doughnuts too', () => {
    const bubbleTea = place('dessert', 0.5, { treat: 'bubble tea' })
    const doughnuts = place('dessert', 0.6, { treat: 'doughnuts' })
    expect(
      inMood([bubbleTea, doughnuts], { mood: 'sweet treat', withKids: true }),
    ).toEqual([bubbleTea, doughnuts])
  })

  it('works on top of whichever mood is chosen', () => {
    expect(only('fresh air', true)).toEqual([playground, beach])
    expect(only('whats on', true)).toEqual([kidsDisco, familyDay, storytime])
    expect(only('culture', true)).toEqual([museum])
  })

  it('leaves nothing for Coffee or A drink', () => {
    expect(only('coffee', true)).toEqual([])
    expect(only('drink', true)).toEqual([])
  })

  it("keeps an event whose type is kids, whatever it's called", () => {
    expect(
      isForKids({ ...event('Storytime in the Park', 1), type: 'kids' }),
    ).toBe(true)
    expect(
      isForKids({ ...event('Storytime in the Park', 1), type: 'talk' }),
    ).toBe(false)
  })

  it('keeps a market event, the same as a market place', () => {
    expect(
      isForKids({ ...event('Twilight Food Market', 1), type: 'market' }),
    ).toBe(true)
  })

  it('keeps a kids event that has another type, by its name', () => {
    expect(isForKids({ ...event('Kids Comedy Hour', 1), type: 'comedy' })).toBe(
      true,
    )
  })

  it('goes by the words in an event name, not bits of other words', () => {
    expect(isForKids(event('Kidman Retrospective', 1))).toBe(false)
    expect(isForKids(event('KIDS ROCK', 1))).toBe(true)
  })

  it("never keeps an 18+ event, even when its name or type says it's for kids", () => {
    const lateNight = { ...event('Kid Kenobi All Night', 1), adultsOnly: true }
    expect(isForKids(lateNight)).toBe(false)
    expect(isForKids({ ...lateNight, type: 'kids' })).toBe(false)
  })

  it('leaves out a park with no facilities at all', () => {
    expect(isForKids(place('park', 1))).toBe(false)
  })
})

describe('the kinds from 7 Dec', () => {
  const restaurant = place('restaurant', 1.1)
  const market = place('market', 1.2)
  const art = place('art', 1.3)
  const zoo = place('zoo', 1.4)
  const aquarium = place('aquarium', 1.5)
  const newKinds = [restaurant, market, art, zoo, aquarium]
  const inThe = (mood: Mood, withKids = false) =>
    inMood(newKinds, { mood, withKids })

  it('keeps restaurants for Dinner, and nothing else', () => {
    expect(inThe('dinner')).toEqual([restaurant])
    expect(only('dinner')).toEqual([])
  })

  it('keeps public art, the zoo and the aquarium for Culture', () => {
    expect(inThe('culture')).toEqual([art, zoo, aquarium])
  })

  it("keeps markets for What's on", () => {
    expect(inThe('whats on')).toEqual([market])
  })

  it('keeps markets, public art, the zoo and the aquarium for With kids, but not restaurants', () => {
    expect(inThe('all', true)).toEqual([market, art, zoo, aquarium])
    expect(inThe('dinner', true)).toEqual([])
  })
})

describe('the deck with a mood chosen', () => {
  const rounds = roundsOf(only('fresh air'), here, 'walk', 'usual', true)

  it('only has picks from that mood', () => {
    expect(rounds.flat()).toHaveLength(5)
    expect(rounds.flat()).not.toContain(cafe)
  })
})
