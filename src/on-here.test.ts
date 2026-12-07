import { describe, expect, it } from 'vitest'
import type { Event } from './event.ts'
import { describeOnHere, eventsAtPlaces, placeOf } from './on-here.ts'
import type { Kind, Place } from './place.ts'
import { nameMatch } from './venue-names.ts'

// Given as Perth time
const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)
const mondayMorning = perth('2026-12-07T11:00')

const place = (
  id: string,
  kind: Kind,
  name: string,
  lat: number,
  lon: number,
  suburb: string,
): Place => ({ id, kind, name, lat, lon, suburb })

// From places.json and events.json on 7 Dec 2026
const courtHotel = place(
  'way/147950122',
  'bar',
  'Court Hotel',
  -31.95025,
  115.86248,
  'Northbridge',
)
const scitech = place(
  'node/13155709840',
  'museum',
  'Scitech',
  -31.94406,
  115.84678,
  'West Perth',
)
const curate = place(
  'node/6923875324',
  'bar',
  'Curate',
  -31.94847,
  115.85834,
  'Northbridge',
)
const southBeach = place(
  'way/50343032',
  'beach',
  'South Beach',
  -32.07621,
  115.75096,
  'South Fremantle',
)
const southBeachCafe = place(
  'way/50335043',
  'cafe',
  'South Beach Cafe',
  -32.07613,
  115.75244,
  'South Fremantle',
)
const wellingtonSquare = place(
  'way/148717270',
  'park',
  'Moort-ak Waadiny / Wellington Square',
  -31.95459,
  115.87194,
  'East Perth',
)
const espressoPerk = place(
  'way/1486439062',
  'cafe',
  'Espresso Perk U Later',
  -31.956,
  115.87343,
  'East Perth',
)
const langleyPark = place(
  'way/4938156',
  'park',
  'Langley Park',
  -31.96149,
  115.86903,
  'Perth',
)
const stirlingGardens = place(
  'way/8112594',
  'park',
  'Stirling Gardens',
  -31.95659,
  115.85995,
  'Perth',
)
const reidLibrary = place(
  'node/6340830369',
  'cafe',
  'Reid Library',
  -31.9788,
  115.81807,
  'Crawley',
)
const museumOfPerth = place(
  'node/13903373944',
  'museum',
  'Museum of Perth',
  -31.95107,
  115.85368,
  'Northbridge',
)
const fremantlePark = place(
  'way/326318611',
  'park',
  'Fremantle Park',
  -32.05002,
  115.75328,
  'Fremantle',
)
const buffaloClub = place(
  'way/142222983',
  'bar',
  'Buffalo Club',
  -32.05488,
  115.74456,
  'Fremantle',
)

const places = [
  courtHotel,
  scitech,
  curate,
  southBeach,
  southBeachCafe,
  wellingtonSquare,
  espressoPerk,
  langleyPark,
  stirlingGardens,
  reidLibrary,
  museumOfPerth,
  fremantlePark,
  buffaloClub,
]

function event(
  name: string,
  venue: string,
  lat: number,
  lon: number,
  overrides: Partial<Event> = {},
): Event {
  return {
    id: `test:${name}`,
    kind: 'event',
    name,
    start: '2026-12-07T18:00:00+08:00',
    end: '2026-12-07T21:00:00+08:00',
    allDay: false,
    venue,
    lat,
    lon,
    price: 'unknown',
    source: 'test',
    credit: 'Test data',
    ...overrides,
  }
}

const hospoHoedown = event('Hospo Hoedown', 'The Court', -31.95025, 115.86247)
const oceans = event(
  'Oceans: The World Beneath the Waves',
  'Scitech',
  -31.9439,
  115.8473,
)
const speakeasy = event(
  'The Speakeasy Comedy Club',
  'Curate Bar',
  -31.9484,
  115.8584,
)
const swimThru = event(
  'Fremantle Ports Swim Thru',
  'South Beach',
  -32.07621,
  115.75096,
)
const socialCricket = event(
  'Tennis Ball Social Cricket',
  'Wellington Square',
  -31.95593,
  115.8728,
)
const skyVista = event(
  'SkyVista at Langley Park – Spring, Christmas & Summer Season',
  'Langley Park West',
  -31.96129,
  115.86677,
)
const lightsTour = event(
  'Free Rio Tinto Christmas Lights Walking Tours',
  'Stirling Gardens',
  -31.95573,
  115.85976,
)

describe('placeOf', () => {
  it("finds the place a live event's venue is", () => {
    expect(placeOf(hospoHoedown, places)).toBe(courtHotel)
    expect(placeOf(oceans, places)).toBe(scitech)
    expect(placeOf(speakeasy, places)).toBe(curate)
    expect(placeOf(socialCricket, places)).toBe(wellingtonSquare)
    expect(placeOf(skyVista, places)).toBe(langleyPark)
    expect(placeOf(lightsTour, places)).toBe(stirlingGardens)
  })

  it('takes the place with the same name over a closer one that has more', () => {
    expect(placeOf(swimThru, places)).toBe(southBeach)
    expect(placeOf(swimThru, [southBeachCafe])).toBeUndefined()
  })

  it('leaves out live venues that only happen to be next to a place', () => {
    const films = event(
      'Minotaur at Lotterywest Films',
      'Lotterywest Films',
      -31.97891,
      115.81807,
    )
    const sundaySesh = event(
      'Sunday Sesh',
      '413 Murray Street',
      -31.95139,
      115.85335,
    )
    const spinifex = event(
      'Spinifex Artists',
      'Japingka Gallery',
      -32.0552,
      115.7445,
    )
    const sundayMusic = event(
      'Sunday Music at WFAC: Blak Christmas',
      'Walyalup Fremantle Arts Centre',
      -32.0477,
      115.75399,
    )
    for (const nextDoor of [films, sundaySesh, spinifex, sundayMusic]) {
      expect(placeOf(nextDoor, places), nextDoor.venue).toBeUndefined()
    }
  })

  it('needs the place to be close, a building closer than a park', () => {
    const acrossTown = { ...oceans, lat: -31.96, lon: 115.86 }
    expect(placeOf(acrossTown, places)).toBeUndefined()
    // About 150 m north, which is still in the square but not in Scitech
    const north = (event: Event) => ({ ...event, lat: event.lat + 0.00135 })
    expect(placeOf(north(oceans), places)).toBeUndefined()
    expect(placeOf(north(socialCricket), places)).toBe(wellingtonSquare)
  })

  it("reaches a zoo's middle from its gate, the same as a park", () => {
    // The middle of Perth Zoo's outline, and a concert at its gate about 280 m away
    const perthZoo = place(
      'way/8046233',
      'zoo',
      'Perth Zoo',
      -31.97696,
      115.85438,
      'South Perth',
    )
    expect(
      placeOf(event('Zoo Twilights', 'Perth Zoo', -31.9747, 115.85315), [
        perthZoo,
      ]),
    ).toBe(perthZoo)
  })

  it('never matches a beach named after its suburb', () => {
    const unnamed: Place = {
      ...place('way/1', 'beach', 'Cottesloe', -31.99, 115.75, 'Cottesloe'),
      unnamed: true,
    }
    expect(
      placeOf(event('Swim', 'Cottesloe', -31.99, 115.75), [unnamed]),
    ).toBeUndefined()
  })
})

describe('nameMatch', () => {
  it('matches when the place or the venue only adds what sort of place it is', () => {
    expect(nameMatch('The Court', courtHotel)).toBe('close')
    expect(nameMatch('Curate Bar', curate)).toBe('close')
    expect(nameMatch('Langley Park West', langleyPark)).toBe('close')
    expect(
      nameMatch('Holy Grounds (Boorloo/Perth)', {
        ...curate,
        name: 'Holy Grounds',
      }),
    ).toBe('same')
    expect(
      nameMatch('Bobèche Cocktail Bar', { ...curate, name: 'Bobeche' }),
    ).toBe('close')
    expect(
      nameMatch('Brookfield Place Perth', {
        ...courtHotel,
        name: 'Brookfield Place',
      }),
    ).toBe('close')
  })

  it("doesn't match a venue that names a different sort of place", () => {
    expect(nameMatch('South Beach', southBeachCafe)).toBeUndefined()
    expect(
      nameMatch('Hyde Park Hotel', { ...langleyPark, name: 'Hyde Park' }),
    ).toBeUndefined()
  })

  it('needs more in common than a word like park, museum or south', () => {
    expect(nameMatch('Museum', museumOfPerth)).toBeUndefined()
    expect(nameMatch('Museum of Perth', museumOfPerth)).toBe('same')
    expect(
      nameMatch('South Beach', {
        ...southBeach,
        name: 'South Fremantle Dog Beach',
      }),
    ).toBeUndefined()
  })

  it("doesn't match a venue that's only the suburb, or adds another place to the name", () => {
    expect(
      nameMatch('Fremantle', {
        ...buffaloClub,
        name: 'Fremantle Buffalo Club',
      }),
    ).toBeUndefined()
    expect(
      nameMatch('Bathers Beach House', {
        ...southBeach,
        name: 'Bathers Beach',
      }),
    ).toBeUndefined()
    expect(
      nameMatch("Fraser's Restaurant, Kings Park", {
        ...langleyPark,
        name: 'Kings Park',
      }),
    ).toBeUndefined()
  })

  it("doesn't match a venue that's another place in the park, whatever word it ends on", () => {
    const kingsPark = { ...langleyPark, name: 'Kings Park' }
    expect(nameMatch('Botanical Cafe, Kings Park', kingsPark)).toBeUndefined()
    expect(nameMatch('Kings Park Tea Rooms West', kingsPark)).toBeUndefined()
  })

  it('knows a restaurant by its name, and a restaurant in a park from the park', () => {
    const frasers = { ...curate, kind: 'restaurant' as const, name: "Fraser's" }
    const kingsPark = { ...langleyPark, name: 'Kings Park' }
    expect(nameMatch("Fraser's Restaurant", frasers)).toBe('close')
    expect(
      nameMatch('Hyde Park Bistro', { ...kingsPark, name: 'Hyde Park' }),
    ).toBeUndefined()
    expect(
      nameMatch("Fraser's Restaurant, Kings Park", kingsPark),
    ).toBeUndefined()
    expect(nameMatch('Restaurant', frasers)).toBeUndefined()
  })
})

describe('eventsAtPlaces', () => {
  it('keeps the soonest event at each place', () => {
    const latinMarket = {
      ...socialCricket,
      id: 'test:latin',
      name: 'Latin Market',
      start: '2026-12-13T00:00:00+08:00',
    }
    const films = event('Minotaur', 'Lotterywest Films', -31.97891, 115.81807)
    const atPlaces = eventsAtPlaces(
      [latinMarket, socialCricket, hospoHoedown, films],
      places,
    )
    expect([...atPlaces]).toEqual([
      [wellingtonSquare.id, socialCricket],
      [courtHotel.id, hospoHoedown],
    ])
  })
})

describe('describeOnHere', () => {
  it('says the type and when it starts tonight', () => {
    expect(
      describeOnHere({ ...hospoHoedown, type: 'dance' }, mondayMorning),
    ).toBe('Dance here tonight, 6 pm')
  })

  it('says today for earlier in the day, and now once it has started', () => {
    const matinee = {
      ...oceans,
      type: 'kids' as const,
      start: '2026-12-07T14:30:00+08:00',
    }
    expect(describeOnHere(matinee, mondayMorning)).toBe(
      'Something for kids here today, 2:30 pm',
    )
    expect(describeOnHere(matinee, perth('2026-12-07T15:00'))).toBe(
      'Something for kids here now',
    )
  })

  it('says today with no time for an event that runs all day', () => {
    const cricket = {
      ...socialCricket,
      type: 'sport' as const,
      allDay: true,
      start: '2026-12-07T00:00:00+08:00',
      end: '2026-12-08T00:00:00+08:00',
    }
    expect(describeOnHere(cricket, mondayMorning)).toBe('Sport here today')
  })

  it('says the day for one later in the week', () => {
    const comedy = {
      ...speakeasy,
      type: 'comedy' as const,
      start: '2026-12-11T19:00:00+08:00',
    }
    expect(describeOnHere(comedy, mondayMorning)).toBe('Comedy here Fri, 7 pm')
    const market = {
      ...socialCricket,
      type: 'market' as const,
      allDay: true,
      start: '2026-12-13T00:00:00+08:00',
    }
    expect(describeOnHere(market, mondayMorning)).toBe('A market here Sun')
  })

  it('says something on, never a guess, with no type', () => {
    expect(describeOnHere(skyVista, mondayMorning)).toBe(
      'Something on here tonight, 6 pm',
    )
  })

  it('reads as a sentence for every type', () => {
    const market = { ...hospoHoedown, type: 'market' as const }
    expect(describeOnHere(market, mondayMorning)).toBe(
      'A market here tonight, 6 pm',
    )
    const gig = { ...hospoHoedown, type: 'live music' as const }
    expect(describeOnHere(gig, mondayMorning)).toBe(
      'Live music here tonight, 6 pm',
    )
    const quiz = { ...hospoHoedown, type: 'quiz' as const }
    expect(describeOnHere(quiz, mondayMorning)).toBe(
      'A quiz night here tonight, 6 pm',
    )
  })
})
