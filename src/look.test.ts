import { describe, expect, it } from 'vitest'
import { lookAt } from './look.ts'

// Perth is UTC+8 all year. On 7 Dec 2026 the sun comes up about 5:05 am and goes down about 7:12 pm.
const perth = (iso: string) => new Date(`${iso}+08:00`)

describe('lookAt', () => {
  it('is day between sunrise and sunset in Auto', () => {
    expect(lookAt(perth('2026-12-07T12:00:00'), 'auto')).toBe('day')
    expect(lookAt(perth('2026-12-07T18:50:00'), 'auto')).toBe('day')
  })

  it('turns to night once the sun has gone down', () => {
    expect(lookAt(perth('2026-12-07T19:30:00'), 'auto')).toBe('night')
    expect(lookAt(perth('2026-12-07T23:59:00'), 'auto')).toBe('night')
  })

  it('stays night until the sun comes up', () => {
    expect(lookAt(perth('2026-12-08T02:00:00'), 'auto')).toBe('night')
    expect(lookAt(perth('2026-12-08T04:45:00'), 'auto')).toBe('night')
    expect(lookAt(perth('2026-12-08T05:30:00'), 'auto')).toBe('day')
  })

  it('follows the shorter winter day', () => {
    // Sunset on 21 Jun is about 5:20 pm
    expect(lookAt(perth('2027-06-21T17:45:00'), 'auto')).toBe('night')
  })

  it('keeps the day look at midnight when Day is chosen', () => {
    expect(lookAt(perth('2026-12-08T00:00:00'), 'day')).toBe('day')
  })

  it('keeps the night look at noon when Night is chosen', () => {
    expect(lookAt(perth('2026-12-07T12:00:00'), 'night')).toBe('night')
  })
})
