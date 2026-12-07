import { describe, expect, it } from 'vitest'
import type { Point } from '../src/place.ts'
import { endsOf, taggedKm, walkOf } from './walks.ts'

// A square about 1.1 km a side in the hills, walked as two ways that meet at both corners
const north: Point[] = [
  [-31.9, 116.05],
  [-31.9, 116.06],
  [-31.91, 116.06],
]
const south: Point[] = [
  [-31.91, 116.06],
  [-31.91, 116.05],
  [-31.9, 116.05],
]
// About 2 km east to west along one latitude, in three ways
const trail: Point[][] = [
  [
    [-32.0, 115.9],
    [-32.0, 115.907],
  ],
  [
    [-32.0, 115.907],
    [-32.0, 115.914],
  ],
  [
    [-32.0, 115.914],
    [-32.0, 115.921],
  ],
]

describe('walkOf', () => {
  it('measures a loop from its ways and calls it a loop when they close', () => {
    expect(walkOf([north, south], {}, [])).toEqual({
      km: 4.1,
      loop: true,
      start: [-31.9, 116.05],
    })
  })

  it('calls it a loop when the ends stop within 100 m of each other', () => {
    // 60 m short of the corner it started from
    const almost: Point[] = [...south.slice(0, -1), [-31.90054, 116.05]]
    expect(walkOf([north, almost], {}, [])?.loop).toBe(true)
  })

  it('calls it one way when the ends are far apart', () => {
    expect(walkOf(trail, {}, [])).toEqual({
      km: 2,
      loop: false,
      start: [-32.0, 115.9],
    })
  })

  it('says nothing about the shape when a gap could be a missing piece', () => {
    // A loop with its last 400 m or so not mapped
    const short: Point[] = [
      [-31.91, 116.06],
      [-31.91, 116.05],
      [-31.9036, 116.05],
    ]
    expect(walkOf([north, short], {}, [])).not.toHaveProperty('loop')
  })

  it('says nothing about the shape of a route tagged roundtrip=yes with its ends far apart', () => {
    expect(walkOf(trail, { roundtrip: 'yes' }, [])).not.toHaveProperty('loop')
  })

  it('takes the length from the distance tag, and leaves the shape out when the ways fall short of it', () => {
    expect(walkOf(trail, { distance: '3.5' }, [])).toEqual({
      km: 3.5,
      start: [-32.0, 115.9],
    })
  })

  it('still reads the shape when the ways come close to the distance tag', () => {
    expect(walkOf(trail, { distance: '2.2 km' }, [])).toMatchObject({
      km: 2.2,
      loop: false,
    })
  })

  it('says nothing for a route whose ways are only a few metres long', () => {
    const stub: Point[] = [
      [-32.21859, 116.0085],
      [-32.21868, 116.0085],
    ]
    expect(walkOf([stub], { distance: '1.2' }, [])).toBeUndefined()
    expect(walkOf([], {}, [])).toBeUndefined()
  })

  it('says nothing for a walk under half a kilometre, which is usually only partly drawn', () => {
    const short: Point[] = [
      [-31.96, 115.83],
      [-31.962, 115.83],
    ]
    expect(walkOf([short], {}, [])).toBeUndefined()
    expect(walkOf([short], { distance: '1.5' }, [])?.km).toBe(1.5)
  })

  it('starts at the end nearest a car park', () => {
    // One about 230 m past the east end and one about 170 m north of the west end
    const carParks: Point[] = [
      [-32.0, 115.9234],
      [-31.9985, 115.9],
    ]
    expect(walkOf(trail, {}, carParks)?.start).toEqual([-32.0, 115.9])
    expect(walkOf(trail, {}, [[-32.0, 115.9234]])?.start).toEqual([
      -32.0, 115.921,
    ])
  })

  it('starts a loop at its point nearest a car park', () => {
    // Just outside the square's south-east corner
    expect(walkOf([north, south], {}, [[-31.911, 116.061]])?.start).toEqual([
      -31.91, 116.06,
    ])
  })

  it('starts at the first end when no car park is within 300 m', () => {
    // About 400 m south of the east end
    expect(walkOf(trail, {}, [[-32.0036, 115.921]])?.start).toEqual([
      -32.0, 115.9,
    ])
  })

  it('rounds the length to 0.1 km', () => {
    expect(walkOf(trail, { distance: '2.04' }, [])?.km).toBe(2)
    expect(walkOf(trail, { distance: '2.06' }, [])?.km).toBe(2.1)
  })
})

describe('endsOf', () => {
  it('finds no ends on a loop and both ends of a line', () => {
    expect(endsOf([north, south])).toEqual([])
    expect(endsOf(trail)).toEqual([
      [-32.0, 115.9],
      [-32.0, 115.921],
    ])
  })

  it('counts the tip of a spur but not where it joins partway along another way', () => {
    const spur: Point[] = [
      [-31.905, 116.06],
      [-31.905, 116.07],
    ]
    const throughTheJoin: Point[] = [
      [-31.9, 116.06],
      [-31.905, 116.06],
      [-31.91, 116.06],
    ]
    const loop: Point[] = [
      [-31.91, 116.06],
      [-31.91, 116.05],
      [-31.9, 116.05],
      [-31.9, 116.06],
    ]
    expect(endsOf([throughTheJoin, loop, spur])).toEqual([[-31.905, 116.07]])
  })
})

describe('taggedKm', () => {
  it('reads km whether or not the tag says so, and metres and miles too', () => {
    expect(taggedKm('17.5')).toBe(17.5)
    expect(taggedKm('2.5 km')).toBe(2.5)
    expect(taggedKm('800 m')).toBe(0.8)
    expect(taggedKm('2 mi')).toBeCloseTo(3.218)
  })

  it('gives nothing for a tag it cannot read', () => {
    expect(taggedKm(undefined)).toBeUndefined()
    expect(taggedKm('about 3 hours')).toBeUndefined()
    expect(taggedKm('0')).toBeUndefined()
  })
})
