import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLon } from './distance.ts'
import {
  afterLocateError,
  afterLocateSuccess,
  isStale,
  positionFromQuery,
  requestFix,
  type Located,
} from './location.ts'

export type LocationState =
  | { status: 'locating' }
  | { status: 'denied'; retry: () => void }
  | { status: 'failed'; retry: () => void }
  | { status: 'found'; here: LatLon }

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
    requestFix(
      // Typed as always there, but missing in some browsers and web views
      'geolocation' in navigator ? navigator.geolocation : undefined,
      (here) => {
        fixedAt.current = Date.now()
        setLocated((previous) => afterLocateSuccess(previous, here))
      },
      (denied) => setLocated((previous) => afterLocateError(previous, denied)),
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
