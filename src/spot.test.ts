import { describe, expect, it } from 'vitest'
import type { Suburb } from './place.ts'
import { matchSuburbs, measuredFrom } from './spot.ts'

const suburb = (name: string, lat = -32, lon = 115.8): Suburb => ({
  name,
  lat,
  lon,
})

// Sorted by name, the way places.json ships them
const suburbs = [
  'Alfred Cove',
  'Beaconsfield',
  'East Fremantle',
  'Fremantle',
  'Mosman Park',
  'Mount Claremont',
  'Mount Hawthorn',
  'Mount Lawley',
  'Mount Nasura',
  'Mount Pleasant',
  'Mount Richon',
  'North Fremantle',
  "O'Connor",
  'Osborne Park',
  'Parkerville',
  'Parkwood',
  'Shenton Park',
  'South Fremantle',
  'Victoria Park',
].map((name) => suburb(name))

const names = (matches: Suburb[]) => matches.map(({ name }) => name)

describe('matchSuburbs', () => {
  it('puts names that start with what was typed first, then a word that starts with it, then the rest', () => {
    expect(names(matchSuburbs(suburbs, 'fre'))).toEqual([
      'Fremantle',
      'East Fremantle',
      'North Fremantle',
      'South Fremantle',
      'Alfred Cove',
    ])
  })

  it('ignores case, accents and spaces around what was typed', () => {
    expect(names(matchSuburbs(suburbs, '  FRÉMANTLE '))).toEqual([
      'Fremantle',
      'East Fremantle',
      'North Fremantle',
      'South Fremantle',
    ])
  })

  it('finds a suburb by a later word', () => {
    expect(names(matchSuburbs(suburbs, 'lawley'))).toEqual(['Mount Lawley'])
  })

  it("finds O'Connor with no apostrophe or an iPhone's curly one", () => {
    expect(names(matchSuburbs(suburbs, 'oconnor'))).toEqual(["O'Connor"])
    expect(names(matchSuburbs(suburbs, 'O’Connor'))).toEqual(["O'Connor"])
  })

  it('gives 8 at most, with the ones that start with it still first', () => {
    expect(names(matchSuburbs(suburbs, 'o'))).toEqual([
      "O'Connor",
      'Osborne Park',
      'Alfred Cove',
      'Beaconsfield',
      'Mosman Park',
      'Mount Claremont',
      'Mount Hawthorn',
      'Mount Lawley',
    ])
  })

  it('gives nothing until something is typed, and nothing for a place outside Perth', () => {
    expect(matchSuburbs(suburbs, '')).toEqual([])
    expect(matchSuburbs(suburbs, '   ')).toEqual([])
    expect(matchSuburbs(suburbs, 'Bunbury')).toEqual([])
  })
})

describe('measuredFrom', () => {
  const fremantle = suburb('Fremantle', -32.05341, 115.75862)
  const forrestPlace = { lat: -31.9516, lon: 115.8587 }

  it("measures from a picked suburb rather than the phone's location", () => {
    expect(
      measuredFrom(fremantle, { status: 'found', here: forrestPlace }),
    ).toEqual({ status: 'found', here: fremantle })
  })

  it('measures from a picked suburb when location is denied or still going', () => {
    expect(measuredFrom(fremantle, { status: 'denied' })).toEqual({
      status: 'found',
      here: fremantle,
    })
    expect(measuredFrom(fremantle, { status: 'locating' })).toEqual({
      status: 'found',
      here: fremantle,
    })
  })

  it("goes by the phone's location when nothing is picked", () => {
    const denied = { status: 'denied' }
    expect(measuredFrom(undefined, denied)).toBe(denied)
    const found = { status: 'found', here: forrestPlace }
    expect(measuredFrom(undefined, found)).toBe(found)
  })
})
