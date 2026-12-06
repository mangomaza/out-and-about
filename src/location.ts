import { distanceKm, type LatLon } from './distance.ts'

const STALE_AFTER_MS = 10 * 60_000

// ?at=lat,lon stands in for the phone's location, for checking the screen and demos away from Perth.
// A shared round's link carries one too, its suburb's point (shared-round.ts).
export function positionFromQuery(search: string): LatLon | undefined {
  const parts = new URLSearchParams(search).get('at')?.split(',') ?? []
  if (parts.length !== 2 || parts.some((part) => part.trim() === '')) {
    return undefined
  }
  const [lat, lon] = parts.map(Number)
  const isValid =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  return isValid ? { lat, lon } : undefined
}

// iOS keeps a home screen app in memory, so coming back hours later needs a fresh fix,
// but a quick trip to Maps and back shouldn't reshuffle the picks
export function isStale(fixedAt: number, now: number): boolean {
  return now - fixedAt > STALE_AFTER_MS
}

const FIX_OPTIONS: PositionOptions = { maximumAge: 60_000, timeout: 15_000 }

// Some browsers have no location at all, and without this Try again would sit on "Finding where you are" for good
export function requestFix(
  geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined,
  onFound: (here: LatLon) => void,
  onFailed: (denied: boolean) => void,
): void {
  if (!geolocation) {
    onFailed(false)
    return
  }
  geolocation.getCurrentPosition(
    ({ coords }) => onFound({ lat: coords.latitude, lon: coords.longitude }),
    (error) => onFailed(error.code === error.PERMISSION_DENIED),
    FIX_OPTIONS,
  )
}

export type Located =
  | { status: 'locating' }
  | { status: 'denied' }
  | { status: 'failed' }
  | { status: 'found'; here: LatLon }

// Asking again after 10 minutes can time out indoors, and that shouldn't wipe picks that still work
export function afterLocateError(previous: Located, denied: boolean): Located {
  if (previous.status === 'found') return previous
  return { status: denied ? 'denied' : 'failed' }
}

const STEADY_KM = 0.1

// GPS wanders a few metres between fixes, and a new position would reset Shuffle and move the list under a tap
export function afterLocateSuccess(previous: Located, here: LatLon): Located {
  if (
    previous.status === 'found' &&
    distanceKm(previous.here, here) <= STEADY_KM
  ) {
    return previous
  }
  return { status: 'found', here }
}
