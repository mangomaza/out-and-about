import { createContext, useEffect, useSyncExternalStore } from 'react'
import { lookAt, type Look } from './look.ts'

const DARK_MODE = '(prefers-color-scheme: dark)'

const prefersDark = () => window.matchMedia(DARK_MODE).matches

function onDarkModeChange(callback: () => void): () => void {
  const query = window.matchMedia(DARK_MODE)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

// The scenes are images, which the page's colours can't reach, so they ask for the look instead
export const LookContext = createContext<Look>('day')

// The CSS picks every colour with light-dark(), so the look is just which scheme the page is in. The
// browser's bar takes the page's own background, so its colour lives in the CSS and nowhere else.
export function applyLook(look: Look): void {
  const page = document.documentElement
  page.dataset.look = look
  const background = getComputedStyle(page).backgroundColor
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', background)
  }
}

export function lookNow(): Look {
  return lookAt(new Date(), prefersDark())
}

// Night after sunset as well as in dark mode (ADR-030). It goes by the same now as the picks, so it
// catches up when the app comes back after a while, and flips straight away with the phone's mode.
export function useLook(now: Date): Look {
  const dark = useSyncExternalStore(onDarkModeChange, prefersDark)
  const look = lookAt(now, dark)
  useEffect(() => applyLook(look), [look])
  return look
}
