import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KIND_COLOURS } from '../src/map/map-style.ts'

// The map's pins can't read the stylesheet, so they keep their own copy of the label colours
describe('KIND_COLOURS', () => {
  it("matches the stylesheet's label colours, day and night", () => {
    const css = readFileSync(
      new URL('../src/index.css', import.meta.url),
      'utf8',
    )
    for (const [group, dayColour] of Object.entries(KIND_COLOURS.day)) {
      const nightColour =
        KIND_COLOURS.night[group as keyof typeof KIND_COLOURS.night]
      expect(css).toContain(
        `--kind-${group}: light-dark(${dayColour}, ${nightColour});`,
      )
    }
  })
})
