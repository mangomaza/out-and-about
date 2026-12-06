import type { LatLon } from './distance.ts'
import { perthTime } from './perth-time.ts'

export interface SunTimes {
  sunrise: Date
  sunset: Date
}

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

// The sun's middle is this far under the horizon when its top edge comes up or goes down, from its
// radius and the way the air bends its light
const HORIZON = -0.833

const radians = (degrees: number) => (degrees * Math.PI) / 180
const degrees = (radians: number) => (radians * 180) / Math.PI

// NOAA's equations count time in Julian centuries from noon on 1 Jan 2000
function julianCentury(at: number): number {
  const julianDay = at / DAY_MS + 2440587.5
  return (julianDay - 2451545) / 36525
}

// Where the sun is at that moment, from NOAA's solar calculator: its declination in degrees, and
// the equation of time, which is how many minutes a sundial runs ahead of the clock
function sunPosition(at: number) {
  const century = julianCentury(at)
  const meanLongitude =
    (280.46646 + century * (36000.76983 + century * 0.0003032)) % 360
  const meanAnomaly = 357.52911 + century * (35999.05029 - 0.0001537 * century)
  const eccentricity =
    0.016708634 - century * (0.000042037 + 0.0000001267 * century)
  const centre =
    Math.sin(radians(meanAnomaly)) *
      (1.914602 - century * (0.004817 + 0.000014 * century)) +
    Math.sin(radians(2 * meanAnomaly)) * (0.019993 - 0.000101 * century) +
    Math.sin(radians(3 * meanAnomaly)) * 0.000289
  const nutation = radians(125.04 - 1934.136 * century)
  const apparentLongitude =
    meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(nutation)
  const meanObliquity =
    23 +
    (26 +
      (21.448 - century * (46.815 + century * (0.00059 - century * 0.001813))) /
        60) /
      60
  const obliquity = meanObliquity + 0.00256 * Math.cos(nutation)

  const declination = degrees(
    Math.asin(
      Math.sin(radians(obliquity)) * Math.sin(radians(apparentLongitude)),
    ),
  )
  const y = Math.tan(radians(obliquity / 2)) ** 2
  const longitude = radians(meanLongitude)
  const anomaly = radians(meanAnomaly)
  const equationOfTime =
    4 *
    degrees(
      y * Math.sin(2 * longitude) -
        2 * eccentricity * Math.sin(anomaly) +
        4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * longitude) -
        0.5 * y * y * Math.sin(4 * longitude) -
        1.25 * eccentricity * eccentricity * Math.sin(2 * anomaly),
    )
  return { declination, equationOfTime }
}

// How many degrees the earth turns between sunrise and solar noon, which is the same as between
// solar noon and sunset
function hourAngle(latitude: number, declination: number): number {
  const lat = radians(latitude)
  const dec = radians(declination)
  return degrees(
    Math.acos(
      (Math.sin(radians(HORIZON)) - Math.sin(lat) * Math.sin(dec)) /
        (Math.cos(lat) * Math.cos(dec)),
    ),
  )
}

// Minutes after the date's UTC midnight that the sun comes up (-1) or goes down (1). The first go
// uses where the sun is at noon, and the second where it is at that first guess, since it moves a
// little over the morning.
function sunCrossing(midnight: number, { lat, lon }: LatLon, side: -1 | 1) {
  let minutes = 720 - 4 * lon
  for (let go = 0; go < 2; go++) {
    const { declination, equationOfTime } = sunPosition(
      midnight + minutes * MINUTE_MS,
    )
    minutes =
      720 - 4 * lon - equationOfTime + side * 4 * hourAngle(lat, declination)
  }
  return new Date(midnight + Math.round(minutes) * MINUTE_MS)
}

// Sunrise and sunset on the Perth day that `on` falls in, to the nearest minute. Solar noon around
// Perth is about 4 am UTC on the same date, so the sums can start from that date's UTC midnight, and
// sunrise lands the evening before in UTC.
export function sunTimes(on: Date, spot: LatLon): SunTimes {
  const { year, month, day } = perthTime(on)
  const midnight = Date.UTC(year, month - 1, day)
  return {
    sunrise: sunCrossing(midnight, spot, -1),
    sunset: sunCrossing(midnight, spot, 1),
  }
}
