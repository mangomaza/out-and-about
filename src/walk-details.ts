import type { AboutLine } from './facilities.ts'
import type { Walk } from './place.ts'

function shapeOf(loop: boolean | undefined): string {
  if (loop === undefined) return ''
  return loop ? ' loop' : ' one way'
}

// "4.2 km loop" or "7.1 km one way" under a walking trail, or just the length when the mapping
// can't say which (ADR-027)
export function describeWalk({ km, loop }: Walk): AboutLine {
  const line = `${km} km${shapeOf(loop)}`
  return { line, spoken: line }
}
