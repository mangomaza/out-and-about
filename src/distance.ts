const EARTH_RADIUS_KM = 6371

export interface LatLon {
  lat: number
  lon: number
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

// Haversine rather than the spherical law of cosines, which can take acos of a hair over 1
// for two points very close together and give NaN
export function distanceKm(from: LatLon, to: LatLon): number {
  const latChange = toRadians(to.lat - from.lat)
  const lonChange = toRadians(to.lon - from.lon)
  const haversine =
    Math.sin(latChange / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(lonChange / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine))
}
