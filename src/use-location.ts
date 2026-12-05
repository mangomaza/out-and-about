import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLon } from './distance.ts'
import { isStale, positionFromQuery } from './location.ts'

type Located =
  | { status: 'locating' }
  | { status: 'denied' }
  | { status: 'failed' }
  | { status: 'found'; here: LatLon }

export type LocationState =
  | { status: 'locating' }
  | { status: 'denied'; retry: () => void }
  | { status: 'failed'; retry: () => void }
  | { status: 'found'; here: LatLon }

const OPTIONS: PositionOptions = { maximumAge: 60_000, timeout: 15_000 }

function startingState(demo: LatLon | undefined): Located {
  if (demo) return { status: 'found', here: demo }
  return 'geolocation' in navigator
    ? { status: 'locating' }
    : { status: 'failed' }
}

export function useLocation(): LocationState {
  const [demo] = useState(() => positionFromQuery(window.location.search))
  const [located, setLocated] = useState<Located>(() => startingState(demo))
  const fixedAt = useRef(0)

  const locate = useCallback(() => {
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => {
        fixedAt.current = Date.now()
        setLocated({
          status: 'found',
          here: { lat: coords.latitude, lon: coords.longitude },
        })
      },
      (error) =>
        setLocated({
          status: error.code === error.PERMISSION_DENIED ? 'denied' : 'failed',
        }),
      OPTIONS,
    )
  }, [])

  useEffect(() => {
    if (demo) return
    locate()
    // A failed or denied fix never gets a time, so coming back after fixing Settings asks again
    const onReturn = () => {
      if (
        document.visibilityState === 'visible' &&
        isStale(fixedAt.current, Date.now())
      ) {
        locate()
      }
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [demo, locate])

  if (located.status === 'denied' || located.status === 'failed') {
    const retry = () => {
      setLocated({ status: 'locating' })
      locate()
    }
    return { status: located.status, retry }
  }
  return located
}
