import { describe, expect, it } from 'vitest'
import { eventType, typeFromName } from './event-types.ts'

describe('typeFromName', () => {
  it('reads the kind of thing from real names that came with no category', () => {
    expect(typeFromName('Sunday Music at WFAC: Blak Christmas')).toBe(
      'live music',
    )
    expect(typeFromName('Let Truth Be Told | Anthology Launch')).toBe('talk')
    expect(typeFromName('West Tech Fest 2026')).toBe('festival')
    expect(typeFromName("Santa's Tiny Home")).toBe('kids')
    expect(typeFromName('Latin Market')).toBe('market')
    expect(typeFromName('Tennis Ball Social Cricket')).toBe('sport')
    expect(typeFromName('Quiz Night at Stories')).toBe('quiz')
    expect(typeFromName('Tuesday Trivia')).toBe('quiz')
    expect(typeFromName('Lake Joondalup Parkrun')).toBe('sport')
    expect(typeFromName('Wanneroo swap meet')).toBe('market')
    expect(typeFromName('16 Days in WA Drumming Circle')).toBe('live music')
  })

  it('lets the more particular kind win when a name has two', () => {
    expect(typeFromName('Perth Comedy Festival')).toBe('comedy')
    expect(typeFromName('Jazz Festival')).toBe('live music')
    expect(typeFromName('Twilight Food Market')).toBe('market')
    expect(typeFromName('Perth Small Bar and Street Art Tour')).toBe('tour')
    expect(typeFromName('Golden Hour: Perth Sunset Dinner Cruise')).toBe('tour')
  })

  it('takes a single, album or EP launch for a gig, and keeps a book launch a talk', () => {
    expect(typeFromName("SIOBHAN COTCHIN - 'TOP SHELF' SINGLE LAUNCH")).toBe(
      'live music',
    )
    expect(typeFromName('Ojay "Saviour (Save Me)" Single Launch')).toBe(
      'live music',
    )
    expect(typeFromName('Debut Album Launch')).toBe('live music')
    expect(typeFromName('Big Sky EP Launch')).toBe('live music')
    expect(typeFromName('Book Launch: Salt Lines')).toBe('talk')
    expect(typeFromName('Let Truth Be Told | Anthology Launch')).toBe('talk')
  })

  it("doesn't take Boxing Day for boxing", () => {
    expect(typeFromName('Netsky | Boxing Day 2026 - Perth')).toBeUndefined()
    expect(typeFromName('Fight Night Boxing')).toBe('sport')
  })

  it('goes by whole words, so a word inside another one never counts', () => {
    expect(typeFromName('Martial Arts Display')).toBeUndefined()
    expect(typeFromName('Bandicoot Walk')).toBeUndefined()
    expect(typeFromName('Runway Night')).toBeUndefined()
  })

  it('gives nothing for a name that says nothing about what it is', () => {
    expect(typeFromName('Northbridge Activation Programme')).toBeUndefined()
    expect(
      typeFromName('SkyVista at Langley Park – Spring, Christmas & Summer'),
    ).toBeUndefined()
    expect(typeFromName('Chatty Cafe')).toBeUndefined()
    expect(
      typeFromName('Board at Lunch - Board Game Wednesdays'),
    ).toBeUndefined()
  })
})

describe('eventType', () => {
  it('takes what the source says over the name', () => {
    expect(eventType("Perth's Ghosts & Dark History Tour", 'theatre')).toBe(
      'theatre',
    )
  })

  it('falls back to the name, then to what the source only hints at', () => {
    expect(eventType('Fringe World Festival', undefined, 'food')).toBe(
      'festival',
    )
    expect(eventType("Pinkie's Wheel of Fortune", undefined, 'food')).toBe(
      'food',
    )
  })

  it('stays unknown when none of them say', () => {
    expect(eventType('Pinkie’s Wheel of Fortune')).toBeUndefined()
  })
})
