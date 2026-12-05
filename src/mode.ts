import type { Mode } from './ranking.ts'

const MODE_KEY = 'out-and-about:mode'

// The app opens on whichever mode I used last, and Walk the first time
export function loadMode(storage: Pick<Storage, 'getItem'>): Mode {
  return storage.getItem(MODE_KEY) === 'drive' ? 'drive' : 'walk'
}

export function saveMode(storage: Pick<Storage, 'setItem'>, mode: Mode): void {
  storage.setItem(MODE_KEY, mode)
}
