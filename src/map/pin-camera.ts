import type { LatLon } from '../distance.ts'

export function centerOutsideView(
  pick: LatLon | undefined,
  contains: (center: [number, number]) => boolean,
): [number, number] | undefined {
  if (!pick) return undefined
  const center: [number, number] = [pick.lon, pick.lat]
  return contains(center) ? undefined : center
}
