import { describe, expect, it } from 'vitest'
import {
  describeClosing,
  describeShut,
  describeTonight,
  describeWeekend,
  isOpenThisWeekend,
  isOpenTonight,
  minutesLeftOpen,
  perthWeekMinute,
  type WeeklyHours,
} from './hours.ts'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// at('Fri', '23:00') is that minute of the week
const at = (day: string, time: string) => {
  const [hour, minute] = time.split(':').map(Number)
  return DAYS.indexOf(day) * 1440 + hour * 60 + minute
}

const week = (byDay: Partial<Record<string, [number, number][]>>) =>
  DAYS.map((day) => byDay[day] ?? [])

const sevenToThree: [number, number][] = [[420, 900]]
const weekdayCafe = week({
  Mon: sevenToThree,
  Tue: sevenToThree,
  Wed: sevenToThree,
  Thu: sevenToThree,
  Fri: sevenToThree,
})
// 5 pm to 2 am on Fridays
const fridayBar = week({ Fri: [[1020, 1560]] })
const allHours: WeeklyHours = DAYS.map(() => [[0, 1440]])

describe('perthWeekMinute', () => {
  it('reads Perth time from the moment, whatever timezone the phone is in', () => {
    // Still Sunday night in UTC, but 7:30 on Monday morning in Perth
    expect(perthWeekMinute(new Date('2026-12-06T23:30:00Z'))).toBe(
      at('Mon', '07:30'),
    )
  })

  it('knows the last minute of Sunday', () => {
    expect(perthWeekMinute(new Date('2026-12-13T23:59:00+08:00'))).toBe(
      at('Sun', '23:59'),
    )
  })
})

describe('minutesLeftOpen', () => {
  it('counts down to closing time', () => {
    expect(minutesLeftOpen(weekdayCafe, at('Mon', '10:00'))).toBe(300)
  })

  it('is shut at closing time and before opening', () => {
    expect(minutesLeftOpen(weekdayCafe, at('Mon', '15:00'))).toBe(0)
    expect(minutesLeftOpen(weekdayCafe, at('Mon', '06:59'))).toBe(0)
  })

  it('stays open past midnight from the night before', () => {
    expect(minutesLeftOpen(fridayBar, at('Sat', '01:00'))).toBe(60)
  })

  it('carries a Sunday night past the end of the week into Monday', () => {
    const sundayLate = week({ Sun: [[1200, 1560]] })
    expect(minutesLeftOpen(sundayLate, at('Mon', '00:30'))).toBe(90)
  })

  it('carries on through midnight at a 24 hour place', () => {
    expect(
      minutesLeftOpen(allHours, at('Wed', '23:50')),
    ).toBeGreaterThanOrEqual(7 * 1440)
  })

  it('is shut in a lunch break', () => {
    const lunchAndDinner = week({
      Tue: [
        [690, 870],
        [1050, 1230],
      ],
    })
    expect(minutesLeftOpen(lunchAndDinner, at('Tue', '14:45'))).toBe(0)
  })
})

describe('describeClosing', () => {
  it('says when it shuts', () => {
    expect(describeClosing(weekdayCafe, at('Mon', '10:00'))).toBe(
      'open till 3 pm',
    )
  })

  it('says a time past midnight as the morning', () => {
    expect(describeClosing(fridayBar, at('Fri', '23:00'))).toBe(
      'open till 2 am',
    )
  })

  it('says midnight rather than 12 am', () => {
    const toMidnight = week({ Thu: [[1080, 1440]] })
    expect(describeClosing(toMidnight, at('Thu', '20:00'))).toBe(
      'open till midnight',
    )
  })

  it('gives the minutes when it shuts off the hour', () => {
    const halfPast = week({ Thu: [[1080, 1350]] })
    expect(describeClosing(halfPast, at('Thu', '20:00'))).toBe(
      'open till 10:30 pm',
    )
  })

  it('says open 24 hours for a place that never shuts', () => {
    expect(describeClosing(allHours, at('Sat', '03:00'))).toBe('open 24 hours')
  })

  it('says nothing when it is shut', () => {
    expect(describeClosing(weekdayCafe, at('Sat', '10:00'))).toBeUndefined()
  })
})

describe('describeShut', () => {
  it('says when it opens later the same day', () => {
    expect(describeShut(weekdayCafe, at('Mon', '06:00'))).toBe(
      'shut now, opens 7 am',
    )
  })

  it('gives the day when it next opens on another one', () => {
    expect(describeShut(weekdayCafe, at('Mon', '16:00'))).toBe(
      'shut now, opens Tue 7 am',
    )
  })

  it('goes round the end of the week to Monday morning', () => {
    expect(describeShut(weekdayCafe, at('Sat', '10:00'))).toBe(
      'shut now, opens Mon 7 am',
    )
    expect(describeShut(weekdayCafe, at('Sun', '23:30'))).toBe(
      'shut now, opens Mon 7 am',
    )
  })

  it('waits most of a week for a place that only opens on Fridays', () => {
    expect(describeShut(fridayBar, at('Sat', '03:00'))).toBe(
      'shut now, opens Fri 5 pm',
    )
  })

  it("just says shut when it doesn't open all week", () => {
    expect(describeShut(week({}), at('Wed', '12:00'))).toBe('shut now')
  })
})

describe('the weekend', () => {
  const saturdayMarket = week({ Sat: [[480, 960]] })
  const bothDays = week({ Sat: [[420, 840]], Sun: [[420, 840]] })
  const differentDays = week({ Sat: [[480, 960]], Sun: [[540, 780]] })

  it('looks ahead to Saturday and Sunday from a weekday', () => {
    expect(isOpenThisWeekend(saturdayMarket, at('Wed', '12:00'), 30)).toBe(true)
    expect(describeWeekend(saturdayMarket, at('Wed', '12:00'), 30)).toBe(
      'Sat 8 am to 4 pm',
    )
  })

  it('leaves out a place that only opens on weekdays', () => {
    expect(isOpenThisWeekend(weekdayCafe, at('Wed', '12:00'), 30)).toBe(false)
  })

  it('says both days once when the hours are the same', () => {
    expect(describeWeekend(bothDays, at('Mon', '09:00'), 30)).toBe(
      'Sat and Sun 7 am to 2 pm',
    )
  })

  it('gives each day when the hours differ', () => {
    expect(describeWeekend(differentDays, at('Sat', '10:00'), 30)).toBe(
      'Sat 8 am to 4 pm, Sun 9 am to 1 pm',
    )
  })

  it('only counts what is left of the weekend once it has started', () => {
    expect(isOpenThisWeekend(saturdayMarket, at('Sun', '15:00'), 30)).toBe(
      false,
    )
    expect(describeWeekend(differentDays, at('Sun', '10:00'), 30)).toBe(
      'Sun 9 am to 1 pm',
    )
  })

  it('leaves out an opening with less than the minutes to go', () => {
    expect(isOpenThisWeekend(saturdayMarket, at('Sat', '15:45'), 30)).toBe(
      false,
    )
  })

  it('does not count a Friday night that runs into Saturday', () => {
    expect(isOpenThisWeekend(fridayBar, at('Wed', '12:00'), 30)).toBe(false)
  })

  it('counts a Saturday night that runs into Sunday as Saturday', () => {
    const saturdayLate = week({ Sat: [[1080, 1560]] })
    expect(describeWeekend(saturdayLate, at('Sun', '01:00'), 30)).toBe(
      'Sat 6 pm to 2 am',
    )
  })

  it('says all day for a place that never shuts', () => {
    expect(describeWeekend(allHours, at('Thu', '12:00'), 30)).toBe(
      'Sat and Sun all day',
    )
  })

  it('joins up a day with a break in it', () => {
    const lunchAndDinner = week({
      Sat: [
        [690, 870],
        [1050, 1260],
      ],
    })
    expect(describeWeekend(lunchAndDinner, at('Thu', '12:00'), 30)).toBe(
      'Sat 11:30 am to 2:30 pm and 5:30 pm to 9 pm',
    )
  })
})

describe('tonight', () => {
  // Planning Wednesday evening at 2 pm, when the evening starts at 6. A place needs an hour from some
  // point in it.
  const afternoon = at('Wed', '14:00')
  const evening = at('Wed', '18:00')
  const onWednesday = (...openings: [number, number][]) =>
    week({ Wed: openings })

  it('says when it shuts for somewhere open now and on into the evening', () => {
    const tillNine = onWednesday([420, 1260])
    expect(isOpenTonight(tillNine, evening, 60)).toBe(true)
    expect(describeTonight(tillNine, afternoon, evening, 60)).toBe('till 9 pm')
  })

  it('says when it opens and shuts for somewhere that opens at 6 pm', () => {
    const bar = onWednesday([1080, 1560])
    expect(describeTonight(bar, afternoon, evening, 60)).toBe(
      'from 6 pm, till 2 am',
    )
  })

  it("says when a bar that's shut now opens, even when it's open by 6", () => {
    const bar = onWednesday([960, 1560])
    expect(describeTonight(bar, afternoon, evening, 60)).toBe(
      'from 4 pm, till 2 am',
    )
  })

  it('says when it opens for somewhere that opens later in the evening', () => {
    const lateBar = onWednesday([1200, 1440])
    expect(describeTonight(lateBar, afternoon, evening, 60)).toBe(
      'from 8 pm, till midnight',
    )
  })

  it('leaves out a café that shuts at 4 pm', () => {
    const shutsAtFour = onWednesday([420, 960])
    expect(isOpenTonight(shutsAtFour, evening, 60)).toBe(false)
    expect(describeTonight(shutsAtFour, afternoon, evening, 60)).toBeUndefined()
  })

  it('needs a whole hour, so 6 to 6:45 pm is not enough', () => {
    expect(isOpenTonight(onWednesday([420, 1125]), evening, 60)).toBe(false)
    expect(
      describeTonight(onWednesday([420, 1140]), afternoon, evening, 60),
    ).toBe('till 7 pm')
  })

  it('skips a short opening for a later one, and says when that opens', () => {
    const splitShift = onWednesday([420, 1110], [1200, 1380])
    expect(describeTonight(splitShift, afternoon, evening, 60)).toBe(
      'from 8 pm, till 11 pm',
    )
  })

  it('says when it opens again for somewhere open now that shuts before the evening', () => {
    const lunchAndDinner = onWednesday([690, 900], [1020, 1320])
    expect(describeTonight(lunchAndDinner, afternoon, evening, 60)).toBe(
      'from 5 pm, till 10 pm',
    )
  })

  it('counts a bar open past midnight near the end of the evening', () => {
    const bar = onWednesday([1080, 1560])
    const late = at('Wed', '23:30')
    expect(describeTonight(bar, late, late, 60)).toBe('till 2 am')
  })

  it('leaves out somewhere that shuts at midnight once the evening is nearly over', () => {
    expect(
      isOpenTonight(onWednesday([1080, 1440]), at('Wed', '23:30'), 60),
    ).toBe(false)
  })

  it("doesn't count tomorrow's opening", () => {
    expect(isOpenTonight(week({ Thu: [[420, 1260]] }), evening, 60)).toBe(false)
  })

  it('carries a Sunday night on into Monday morning', () => {
    const sundayLate = week({ Sun: [[1080, 1440]], Mon: [[0, 120]] })
    expect(
      describeTonight(sundayLate, at('Sun', '14:00'), at('Sun', '18:00'), 60),
    ).toBe('from 6 pm, till 2 am')
  })

  it('says open all night for somewhere that never shuts', () => {
    expect(describeTonight(allHours, afternoon, evening, 60)).toBe(
      'open all night',
    )
  })
})
