import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  describeWeather,
  forecastNear,
  hourAt,
  isHot,
  isWet,
  weatherWord,
  type Forecast,
  type ForecastPoint,
  type Hour,
  type WeatherFile,
} from './weather.ts'

const perth = (dateAndTime: string) => new Date(`${dateAndTime}:00+08:00`)

// Friday 11 Dec 2026, so Saturday is hour 24 on and Sunday hour 48 on
const FRIDAY = '2026-12-11T00:00:00+08:00'
const hourOf = (day: 'fri' | 'sat' | 'sun', hour: number) =>
  ({ fri: 0, sat: 24, sun: 48 })[day] + hour

// A mild, dry, clear forecast from Friday's midnight, with whatever hours a test changes
function forecast(
  change: (index: number) => Partial<Hour> = () => ({}),
  hours = 72,
): Forecast {
  const list = Array.from({ length: hours }, (_, index) => ({
    temperature: 24,
    rainChance: 0,
    code: 0,
    ...change(index),
  }))
  return {
    name: 'Perth CBD',
    lat: -31.9523,
    lon: 115.8613,
    temperature: list.map(({ temperature }) => temperature),
    rainChance: list.map(({ rainChance }) => rainChance),
    code: list.map(({ code }) => code),
    startsAt: Date.parse(FRIDAY),
  }
}

const point = (name: string, lat: number, lon: number): ForecastPoint => ({
  name,
  lat,
  lon,
  temperature: [],
  rainChance: [],
  code: [],
})

describe('forecastNear', () => {
  const file: WeatherFile = {
    fetched: '2026-12-10T22:17:00.000Z',
    start: '2026-12-11T06:00:00+08:00',
    points: [
      point('Joondalup', -31.7448, 115.7661),
      point('Perth CBD', -31.9523, 115.8613),
      point('Fremantle', -32.0569, 115.7439),
      point('Rockingham', -32.2769, 115.7298),
      point('Kalamunda', -31.9757, 116.0573),
    ],
  }

  it('picks the point nearest the spot the picks are measured from', () => {
    const cottesloe = { lat: -31.9959, lon: 115.7581 }
    const scarborough = { lat: -31.8943, lon: 115.7572 }
    const mundaring = { lat: -31.8988, lon: 116.1669 }
    expect(forecastNear(file, cottesloe)?.name).toBe('Fremantle')
    expect(forecastNear(file, scarborough)?.name).toBe('Perth CBD')
    expect(forecastNear(file, mundaring)?.name).toBe('Kalamunda')
  })

  it("starts the point's hours where the file does", () => {
    const cbd = { lat: -31.9516, lon: 115.8587 }
    expect(forecastNear(file, cbd)?.startsAt).toBe(
      Date.parse('2026-12-11T06:00:00+08:00'),
    )
  })

  it('has nothing when the file has no points', () => {
    expect(
      forecastNear({ ...file, points: [] }, { lat: -31.95, lon: 115.86 }),
    ).toBeUndefined()
  })
})

describe('hourAt', () => {
  const evening = forecast((index) =>
    index === hourOf('fri', 18)
      ? { temperature: 27, rainChance: 10, code: 2 }
      : {},
  )

  it('finds the Perth hour a time falls in', () => {
    expect(hourAt(evening, perth('2026-12-11T18:30'))).toEqual({
      temperature: 27,
      rainChance: 10,
      code: 2,
    })
  })

  it('has nothing before the forecast starts', () => {
    expect(hourAt(evening, perth('2026-12-10T23:59'))).toBeUndefined()
  })

  it('has nothing once the forecast runs out', () => {
    expect(hourAt(evening, perth('2026-12-14T00:00'))).toBeUndefined()
  })

  it('has nothing for an hour Open-Meteo left a gap in', () => {
    const gap = forecast()
    gap.rainChance[hourOf('fri', 18)] = null
    expect(hourAt(gap, perth('2026-12-11T18:30'))).toBeUndefined()
  })
})

describe('weatherWord', () => {
  it.each([
    [0, 'clear'],
    [1, 'clear'],
    [2, 'some cloud'],
    [3, 'cloudy'],
    [45, 'fog'],
    [53, 'drizzle'],
    [63, 'rain'],
    [81, 'showers'],
    [95, 'storms'],
    [99, 'storms'],
  ])('calls code %i %s', (code, word) => {
    expect(weatherWord(code)).toBe(word)
  })

  it('has no word for snow, which Perth never gets', () => {
    expect(weatherWord(73)).toBeUndefined()
  })
})

describe('isWet', () => {
  const fridayEvening = perth('2026-12-11T18:30')
  const withHour = (hour: number, change: Partial<Hour>) =>
    forecast((index) => (index === hourOf('fri', hour) ? change : {}))

  it('is wet when rain is more likely than not this hour', () => {
    expect(isWet(withHour(18, { rainChance: 50 }), fridayEvening)).toBe(true)
  })

  it('is wet when rain is likely the hour after', () => {
    expect(isWet(withHour(19, { rainChance: 70 }), fridayEvening)).toBe(true)
  })

  it('is wet with rain, showers or storms forecast, whatever the chance', () => {
    for (const code of [61, 80, 95]) {
      expect(isWet(withHour(18, { rainChance: 20, code }), fridayEvening)).toBe(
        true,
      )
    }
  })

  it('stays dry with drizzle at a 40% chance', () => {
    expect(
      isWet(withHour(18, { rainChance: 40, code: 53 }), fridayEvening),
    ).toBe(false)
  })

  it('stays dry when rain is likely in two hours', () => {
    expect(isWet(withHour(20, { rainChance: 90 }), fridayEvening)).toBe(false)
  })

  it("stays dry when the forecast doesn't cover this hour, even with rain in the next", () => {
    const gapThenRain = withHour(19, { rainChance: 90 })
    gapThenRain.temperature[hourOf('fri', 18)] = null
    expect(isWet(gapThenRain, fridayEvening)).toBe(false)
  })
})

describe('isHot', () => {
  const hotFrom = (hour: number) =>
    forecast((index) =>
      index >= hourOf('fri', hour) ? { temperature: 36 } : {},
    )

  it('is hot at 35° in the afternoon', () => {
    const at35 = forecast(() => ({ temperature: 35 }))
    expect(isHot(at35, perth('2026-12-11T14:00'))).toBe(true)
  })

  it('is hot when the next hour gets to 35°', () => {
    expect(isHot(hotFrom(12), perth('2026-12-11T11:30'))).toBe(true)
  })

  it('is not hot at 34°', () => {
    const at34 = forecast(() => ({ temperature: 34 }))
    expect(isHot(at34, perth('2026-12-11T14:00'))).toBe(false)
  })

  it('is not hot before 10 am or from 6 pm, however warm', () => {
    expect(isHot(hotFrom(0), perth('2026-12-11T09:59'))).toBe(false)
    expect(isHot(hotFrom(0), perth('2026-12-11T18:00'))).toBe(false)
    expect(isHot(hotFrom(0), perth('2026-12-11T10:00'))).toBe(true)
  })
})

describe('isHot on a phone set to another timezone', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/London')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("still goes by Perth's afternoon", () => {
    const hot = forecast(() => ({ temperature: 38 }))
    // 2 pm in Perth, 6 am in London
    expect(isHot(hot, perth('2026-12-11T14:00'))).toBe(true)
    // 10 pm in Perth, 2 pm in London
    expect(isHot(hot, perth('2026-12-11T22:00'))).toBe(false)
  })
})

describe('describeWeather for Now', () => {
  const fridayEvening = perth('2026-12-11T18:30')

  it("gives the hour's temperature and a word for the sky", () => {
    expect(describeWeather(forecast(), 'now', fridayEvening)).toEqual({
      text: '24° clear',
      spoken: '24 degrees, clear',
    })
  })

  it('names the rain that is coming next hour', () => {
    const showersAtSeven = forecast((index) =>
      index === hourOf('fri', 19) ? { rainChance: 60, code: 80 } : {},
    )
    expect(describeWeather(showersAtSeven, 'now', fridayEvening)?.text).toBe(
      '24° showers',
    )
  })

  it("says rain likely when the chance is up but the forecast's code is dry", () => {
    const likely = forecast((index) =>
      index === hourOf('fri', 18) ? { rainChance: 60, code: 3 } : {},
    )
    expect(describeWeather(likely, 'now', fridayEvening)).toEqual({
      text: '24° rain likely',
      spoken: '24 degrees, rain likely',
    })
  })

  it('gives just the temperature for a code with no word', () => {
    const snow = forecast(() => ({ code: 73 }))
    expect(describeWeather(snow, 'now', fridayEvening)).toEqual({
      text: '24°',
      spoken: '24 degrees',
    })
  })

  it("says nothing when the forecast doesn't cover the hour", () => {
    expect(
      describeWeather(forecast(), 'now', perth('2026-12-14T09:00')),
    ).toBeUndefined()
  })
})

describe('describeWeather for Tonight', () => {
  it('gives the weather for 6 pm when planning from the afternoon', () => {
    const coolingDown = forecast((index) =>
      index === hourOf('fri', 18) ? { temperature: 21 } : { temperature: 30 },
    )
    expect(
      describeWeather(coolingDown, 'tonight', perth('2026-12-11T14:00')),
    ).toEqual({ text: '21° clear', spoken: '21 degrees, clear' })
  })

  it('names the rain coming in the first hours of the evening', () => {
    const showersAtSeven = forecast((index) =>
      index === hourOf('fri', 19) ? { rainChance: 60, code: 80 } : {},
    )
    expect(
      describeWeather(showersAtSeven, 'tonight', perth('2026-12-11T14:00'))
        ?.text,
    ).toBe('24° showers')
  })

  it('gives the hour it is once the evening has started', () => {
    const warmAtNine = forecast((index) =>
      index === hourOf('fri', 21) ? { temperature: 27 } : {},
    )
    expect(
      describeWeather(warmAtNine, 'tonight', perth('2026-12-11T21:20'))?.text,
    ).toBe('27° clear')
  })
})

describe('describeWeather for This weekend', () => {
  const fridayEvening = perth('2026-12-11T18:30')
  const highs = (saturday: number, sunday: number) => (index: number) => {
    if (index === hourOf('sat', 14)) return { temperature: saturday }
    if (index === hourOf('sun', 15)) return { temperature: sunday }
    return {}
  }

  it("gives each day's daytime high", () => {
    expect(
      describeWeather(forecast(highs(33, 31)), 'weekend', fridayEvening),
    ).toEqual({
      text: 'Sat 33° · Sun 31°',
      spoken: '33 degrees on Saturday and 31 degrees on Sunday',
    })
  })

  it("leaves out a hot night, since it's the daytime high", () => {
    const hotNight = forecast((index) =>
      index === hourOf('sat', 22) ? { temperature: 30 } : {},
    )
    expect(describeWeather(hotNight, 'weekend', fridayEvening)?.text).toBe(
      'Sat 24° · Sun 24°',
    )
  })

  it('says showers for a day with rain likely, rather than its high', () => {
    const wetSunday = forecast((index) => {
      if (index === hourOf('sat', 14)) return { temperature: 33 }
      if (index === hourOf('sun', 11)) return { rainChance: 70, code: 80 }
      return {}
    })
    expect(describeWeather(wetSunday, 'weekend', fridayEvening)).toEqual({
      text: 'Sat 33° · Sun showers',
      spoken: '33 degrees on Saturday and showers on Sunday',
    })
  })

  it('gives the worst of a wet day, so storms beat showers', () => {
    const stormySaturday = forecast((index) => {
      if (index === hourOf('sat', 11)) return { rainChance: 60, code: 80 }
      if (index === hourOf('sat', 16)) return { rainChance: 80, code: 95 }
      return {}
    })
    expect(
      describeWeather(stormySaturday, 'weekend', fridayEvening)?.text,
    ).toBe('Sat storms · Sun 24°')
  })

  it('only gives Sunday once Saturday is over', () => {
    expect(
      describeWeather(
        forecast(highs(33, 31)),
        'weekend',
        perth('2026-12-13T09:00'),
      ),
    ).toEqual({ text: 'Sun 31°', spoken: '31 degrees on Sunday' })
  })

  it('looks at next weekend from Sunday evening', () => {
    const tenDays = forecast(
      (index) => (index === 8 * 24 + 13 ? { temperature: 29 } : {}),
      10 * 24,
    )
    expect(
      describeWeather(tenDays, 'weekend', perth('2026-12-13T19:00'))?.text,
    ).toBe('Sat 29° · Sun 24°')
  })

  it('says nothing when the forecast stops partway through Sunday', () => {
    const untilSundayNoon = forecast(() => ({}), hourOf('sun', 12))
    expect(
      describeWeather(untilSundayNoon, 'weekend', fridayEvening),
    ).toBeUndefined()
  })
})

describe('describeWeather for This weekend once the weekend has started', () => {
  // weather.json starts at the hour of the deploy, like the 11:17 am one
  const fromDeploy = (start: string): Forecast => ({
    ...forecast(),
    startsAt: Date.parse(`${start}:00+08:00`),
  })

  it('still gives Saturday on Saturday afternoon, from a file that starts after 10 am', () => {
    expect(
      describeWeather(
        fromDeploy('2026-12-12T11:00'),
        'weekend',
        perth('2026-12-12T14:00'),
      ),
    ).toEqual({
      text: 'Sat 24° · Sun 24°',
      spoken: '24 degrees on Saturday and 24 degrees on Sunday',
    })
  })

  it('still gives Sunday on Sunday afternoon', () => {
    expect(
      describeWeather(
        fromDeploy('2026-12-13T11:00'),
        'weekend',
        perth('2026-12-13T13:00'),
      )?.text,
    ).toBe('Sun 24°')
  })

  it("goes by the rest of the day, so the morning's showers don't count by the afternoon", () => {
    const showersAtEleven = forecast((index) =>
      index === hourOf('sat', 11) ? { rainChance: 80, code: 80 } : {},
    )
    expect(
      describeWeather(showersAtEleven, 'weekend', perth('2026-12-12T09:00'))
        ?.text,
    ).toBe('Sat showers · Sun 24°')
    expect(
      describeWeather(showersAtEleven, 'weekend', perth('2026-12-12T14:30'))
        ?.text,
    ).toBe('Sat 24° · Sun 24°')
  })

  it("leaves Saturday out once its daytime's over", () => {
    expect(
      describeWeather(forecast(), 'weekend', perth('2026-12-12T19:00')),
    ).toEqual({ text: 'Sun 24°', spoken: '24 degrees on Sunday' })
  })
})
