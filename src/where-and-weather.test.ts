import { describe, expect, it } from 'vitest'
import { describeWeather } from './weather.ts'
import {
  describeWhereAndWeather,
  speakWhereAndWeather,
} from './where-and-weather.ts'

const northbridge = {
  id: 'russell-square',
  kind: 'park',
  name: 'Russell Square',
  suburb: 'Northbridge',
  lat: -31.9466,
  lon: 115.8556,
} as const
const here = { lat: -31.9516, lon: 115.8587 }
const farAway = { lat: -32, lon: 115.5 }
const cloudy = { text: '23° cloudy', spoken: '23 degrees, cloudy' }

describe('the line under the title', () => {
  it('shows the suburb and current weather without a clock', () => {
    expect(
      describeWhereAndWeather([northbridge], here, undefined, cloudy),
    ).toBe('Northbridge · 23° cloudy')
  })

  it('uses the evening forecast without repeating Tonight', () => {
    const now = new Date('2026-12-12T17:00:00+08:00')
    const forecast = {
      ...here,
      name: 'Perth',
      startsAt: now.getTime(),
      temperature: [23, 19],
      rainChance: [0, 0],
      code: [3, 0],
    }
    const note = describeWeather(forecast, 'tonight', now)
    expect(describeWhereAndWeather([northbridge], here, undefined, note)).toBe(
      'Northbridge · 19° clear',
    )
  })

  it('keeps the forecast for both weekend days', () => {
    const weekend = {
      text: 'Sat 33° · Sun showers',
      spoken: '33 degrees on Saturday and showers on Sunday',
    }
    expect(
      describeWhereAndWeather([northbridge], here, undefined, weekend),
    ).toBe('Northbridge · Sat 33° · Sun showers')
  })

  it('shows just the suburb when weather is missing', () => {
    expect(describeWhereAndWeather([northbridge], here)).toBe('Northbridge')
  })

  it('shows the weather alone when no suburb is in range', () => {
    expect(
      describeWhereAndWeather([northbridge], farAway, undefined, cloudy),
    ).toBe('23° cloudy')
  })

  it('says Near you when neither a suburb nor weather is available', () => {
    expect(describeWhereAndWeather([northbridge], farAway)).toBe('Near you')
  })

  it('uses the picked suburb name even if the closest place is in another suburb', () => {
    expect(describeWhereAndWeather([northbridge], here, 'Perth')).toBe('Perth')
  })

  it('reads the weather in words with the suburb', () => {
    expect(speakWhereAndWeather([northbridge], here, undefined, cloudy)).toBe(
      'Northbridge, 23 degrees, cloudy',
    )
    expect(speakWhereAndWeather([], here, undefined, cloudy)).toBe(
      cloudy.spoken,
    )
  })
})
