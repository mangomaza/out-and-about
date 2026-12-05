import type { Mode } from './ranking.ts'

const MODE_KEY = 'out-and-about:mode'

// The app opens on whichever mode I used last, and Walk the first time.
// Storage comes in as a getter because Safari throws on touching localStorage at all when it blocks every cookie.
export function loadMode(storage: () => Pick<Storage, 'getItem'>): Mode {
  try {
    return storage().getItem(MODE_KEY) === 'drive' ? 'drive' : 'walk'
  } catch {
    return 'walk'
  }
}

export function saveMode(
  storage: () => Pick<Storage, 'setItem'>,
  mode: Mode,
): void {
  try {
    storage().setItem(MODE_KEY, mode)
  } catch {
    // Blocked storage only means the mode isn't remembered next time
  }
}
