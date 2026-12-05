import { useEffect, useState } from 'react'
import type { Place } from './place.ts'

export type PlacesState =
  | { status: 'loading' }
  | { status: 'failed'; retry: () => void }
  | { status: 'ready'; places: Place[] }

// places.json only exists in the deploy, so it's fetched rather than bundled (docs/design.md)
async function fetchPlaces(): Promise<Place[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}places.json`)
  if (!response.ok) throw new Error(`places.json answered ${response.status}`)
  const body: unknown = await response.json()
  const places =
    typeof body === 'object' && body !== null && 'places' in body
      ? body.places
      : undefined
  if (!Array.isArray(places)) throw new Error('places.json has no places list')
  return places as Place[]
}

export function usePlaces(): PlacesState {
  const [attempt, setAttempt] = useState(0)
  const [places, setPlaces] = useState<Place[] | 'loading' | 'failed'>(
    'loading',
  )

  useEffect(() => {
    let isCurrent = true
    fetchPlaces().then(
      (loaded) => isCurrent && setPlaces(loaded),
      () => isCurrent && setPlaces('failed'),
    )
    return () => {
      isCurrent = false
    }
  }, [attempt])

  if (places === 'loading') return { status: 'loading' }
  if (places === 'failed') {
    const retry = () => {
      setPlaces('loading')
      setAttempt((count) => count + 1)
    }
    return { status: 'failed', retry }
  }
  return { status: 'ready', places }
}
