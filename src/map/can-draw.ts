// The part of a canvas this needs, so the tests can pass in a fake one
interface Canvas {
  getContext(kind: 'webgl2'): {
    getExtension(name: 'WEBGL_lose_context'): { loseContext(): void } | null
  } | null
}

// MapLibre 6 draws with WebGL 2 and nothing else, so without it the Map tab says so rather than
// downloading 450 KB that can't run (ADR-032). The context it tries gets given straight back, since
// a browser only lets a page have a few at once.
export function canDrawMaps(canvas: Canvas): boolean {
  const context = canvas.getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return context !== null
}
