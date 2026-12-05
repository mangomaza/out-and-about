import { useEffect, useState } from 'react'
import { isStale } from './location.ts'

// Fixed while it's on screen, so a café shutting doesn't reshuffle the round under my thumb, and the
// time under the title says when the picks are for. iOS keeps the app in memory though, so coming
// back to it later catches up with the time.
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const onReturn = () => {
      if (
        document.visibilityState === 'visible' &&
        isStale(now.getTime(), Date.now())
      ) {
        setNow(new Date())
      }
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [now])
  return now
}
