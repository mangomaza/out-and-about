import { useSyncExternalStore } from 'react'

const query = '(min-width: 64rem)'
const isWide = () => window.matchMedia(query).matches

function subscribe(update: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

export const useWide = () => useSyncExternalStore(subscribe, isWide)
