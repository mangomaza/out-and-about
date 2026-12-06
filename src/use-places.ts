import { useEffect, useState } from 'react'
import { keepingLastGood } from './fetch-again.ts'
import type { Place, Suburb } from './place.ts'

interface PlacesFile {
  places: Place[]
  suburbs: Suburb[]
}

export type PlacesState =
  | { status: 'loading' }
  | { status: 'failed'; retry: () => void }
  | ({ status: 'ready' } & PlacesFile)

// places.json only exists in the deploy, so it's fetched rather than bundled (docs/design.md)
async function fetchPlaces(): Promise<PlacesFile> {
  const response = await fetch(`${import.meta.env.BASE_URL}places.json`)
  if (!response.ok) throw new Error(`places.json answered ${response.status}`)
  const body: unknown = await response.json()
  const { places, suburbs } =
    typeof body === 'object' && body !== null
      ? (body as Partial<Record<keyof PlacesFile, unknown>>)
      : {}
  if (!Array.isArray(places)) throw new Error('places.json has no places list')
  // A pull from before the picker has no suburbs, and the picker stays hidden until one does
  return {
    places: places as Place[],
    suburbs: Array.isArray(suburbs) ? (suburbs as Suburb[]) : [],
  }
}

// Fetched again each time now catches up, so the weekly pull reaches a home screen app that's been
// open for days, and a refetch that fails keeps the places on screen
export function usePlaces(now: Date): PlacesState {
  const [attempt, setAttempt] = useState(0)
  const [file, setFile] = useState<PlacesFile | 'loading' | 'failed'>('loading')
  const [load] = useState(() => keepingLastGood(fetchPlaces))

  useEffect(() => {
    let isCurrent = true
    load().then(
      (loaded) => isCurrent && setFile(loaded),
      () => isCurrent && setFile('failed'),
    )
    return () => {
      isCurrent = false
    }
  }, [load, attempt, now])

  if (file === 'loading') return { status: 'loading' }
  if (file === 'failed') {
    const retry = () => {
      setFile('loading')
      setAttempt((count) => count + 1)
    }
    return { status: 'failed', retry }
  }
  return { status: 'ready', ...file }
}
