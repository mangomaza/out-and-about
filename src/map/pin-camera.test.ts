import { describe, expect, it } from 'vitest'
import { centerOutsideView } from './pin-camera.ts'

const pick = { lat: -31.95, lon: 115.86 }
const inView = ([lon, lat]: [number, number]) =>
  lon > 115.8 && lon < 115.9 && lat > -32 && lat < -31.9

describe('following a deck pin', () => {
  it('keeps the camera still when there is no top card', () => {
    expect(centerOutsideView(undefined, inView)).toBeUndefined()
  })

  it('keeps the camera still when the pin is in view', () => {
    expect(centerOutsideView(pick, inView)).toBeUndefined()
  })

  it('centres on the pin when it is outside the view', () => {
    expect(centerOutsideView({ ...pick, lon: 116 }, inView)).toEqual([
      116, -31.95,
    ])
  })
})
