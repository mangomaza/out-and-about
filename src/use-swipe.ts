import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import {
  pressAction,
  stampsFor,
  swipeOutcome,
  tiltFor,
  type DeckPress,
  type Outcome,
} from './deck.ts'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const reducedMotion = () => window.matchMedia(REDUCED_MOTION).matches

// Under this it's still a tap, and over it the finger's going one way or the other
const SLOP = 8
// A little longer than the fly-off in index.css, in case its transitionend never comes
const FLY_BACKSTOP = 400

interface Drag {
  pointer: number
  x: number
  y: number
  dx: number
  moving: boolean
}

// The top card follows the finger with pointer events, so there's no library (ADR-031). While it's
// held, the card's transform and the stamps come from CSS variables set straight on it, so a drag
// never goes through React. Let go past a third of its width and it flies off and goes, and
// otherwise it springs back. Without motion it doesn't tip or fly, and the next card just appears.
export function useSwipe(
  card: RefObject<HTMLElement | null>,
  topKey: string | undefined,
  // Straight away, as the card's let go or a button's pressed, so the heart fills while it flies
  letGo: (outcome: Outcome) => void,
  // Once it's off the screen
  gone: (outcome: Outcome) => void,
) {
  const drag = useRef<Drag>(undefined)
  const dragged = useRef(false)
  const finishFlight = useRef<() => void>(undefined)
  const queued = useRef<Outcome>(undefined)

  const place = (element: HTMLElement, dx: number) => {
    const width = element.offsetWidth
    const { save, skip } = stampsFor(dx, width)
    const tilt = reducedMotion() ? 0 : tiltFor(dx, width)
    element.style.setProperty('--dx', `${dx}px`)
    element.style.setProperty('--tilt', `${tilt}deg`)
    element.style.setProperty('--save', String(save))
    element.style.setProperty('--skip', String(skip))
  }

  const springBack = (element: HTMLElement) => {
    element.removeAttribute('data-motion')
    place(element, 0)
  }

  const fling = (outcome: Outcome) => {
    if (finishFlight.current) return
    letGo(outcome)
    const element = card.current
    if (!element || reducedMotion()) {
      gone(outcome)
      return
    }
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(backstop)
      element.removeEventListener('transitionend', onEnd)
      gone(outcome)
    }
    // The stamps fade too, and their transitionend bubbles up, so it waits for the card's own
    const onEnd = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === 'transform') {
        finish()
      }
    }
    element.addEventListener('transitionend', onEnd)
    const backstop = setTimeout(finish, FLY_BACKSTOP)
    finishFlight.current = finish
    element.setAttribute('data-motion', 'flying')
    place(element, (outcome === 'saved' ? 1.5 : -1.5) * element.offsetWidth)
  }

  const press = (input: DeckPress, topIsSaved: boolean, unsave: () => void) => {
    const finish = finishFlight.current
    const action = pressAction(input, Boolean(finish), topIsSaved)
    const outcome = input === 'save' ? 'saved' : input
    if (action === 'unsave') unsave()
    else if (action === 'queue') {
      queued.current = outcome
      finish?.()
    } else fling(outcome)
  }

  const flingQueued = useEffectEvent(fling)
  useLayoutEffect(() => {
    // A transition can end before React commits the next card. Until then, presses still queue.
    finishFlight.current = undefined
    const outcome = queued.current
    queued.current = undefined
    if (topKey && outcome) flingQueued(outcome)
  }, [topKey])

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    dragged.current = false
    if (finishFlight.current || !event.isPrimary || event.button !== 0) return
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      moving: false,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const held = drag.current
    const element = card.current
    if (!held || !element || event.pointerId !== held.pointer) return
    const dx = event.clientX - held.x
    const dy = event.clientY - held.y
    if (!held.moving) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
      // Mostly up or down is the page scrolling, which touch-action: pan-y leaves to the browser
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.current = undefined
        return
      }
      held.moving = true
      element.setPointerCapture(event.pointerId)
      element.setAttribute('data-motion', 'dragging')
    }
    held.dx = dx
    place(element, dx)
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const held = drag.current
    const element = card.current
    drag.current = undefined
    if (!held?.moving || !element || event.pointerId !== held.pointer) return
    dragged.current = true
    const outcome = swipeOutcome(held.dx, element.offsetWidth)
    if (outcome) fling(outcome)
    else springBack(element)
  }

  const onPointerCancel = () => {
    const held = drag.current
    drag.current = undefined
    if (held?.moving && card.current) springBack(card.current)
  }

  // A drag that started on a link isn't a tap on it
  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (!dragged.current) return
    dragged.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  return {
    press,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture,
    },
  }
}
