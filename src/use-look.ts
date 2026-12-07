import { createContext, useEffect } from 'react'
import { lookAt, type Look, type LookChoice } from './look.ts'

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

// Auto goes by the same now as the picks, so it catches up when the app comes back after a while.
export function useLook(now: Date, choice: LookChoice): Look {
  const look = lookAt(now, choice)
  useEffect(() => applyLook(look), [look])
  return look
}
