import { describe, expect, it } from 'vitest'
import { lazyOnly, type BuiltFile } from './precache.ts'

const imported = (css: string[] = [], assets: string[] = []) => ({
  importedCss: new Set(css),
  importedAssets: new Set(assets),
})

// Shaped like the app's build with the map in: the page's chunk, a font and a scene it needs, the
// map's chunk with its CSS and MapLibre's worker, and the files from public/
function bundle(): Record<string, BuiltFile> {
  return {
    'index.html': { type: 'asset' },
    'assets/index-a1.js': {
      type: 'chunk',
      isEntry: true,
      imports: [],
      viteMetadata: imported(
        ['assets/index-b2.css'],
        ['assets/park-c3.svg', 'assets/gabarito-d4.woff2'],
      ),
    },
    'assets/index-b2.css': { type: 'asset' },
    'assets/park-c3.svg': { type: 'asset' },
    'assets/gabarito-d4.woff2': { type: 'asset' },
    'assets/MapView-e5.js': {
      type: 'chunk',
      isDynamicEntry: true,
      imports: [],
      viteMetadata: imported(
        ['assets/MapView-f6.css'],
        ['assets/maplibre-gl-worker-g7.mjs'],
      ),
    },
    'assets/MapView-f6.css': { type: 'asset' },
    'assets/maplibre-gl-worker-g7.mjs': { type: 'asset' },
    'manifest.webmanifest': { type: 'asset' },
  }
}

describe('lazyOnly', () => {
  it('picks out a lazily loaded chunk with its CSS and worker', () => {
    expect(lazyOnly(bundle())).toEqual(
      new Set([
        'assets/MapView-e5.js',
        'assets/MapView-f6.css',
        'assets/maplibre-gl-worker-g7.mjs',
      ]),
    )
  })

  it('keeps everything when nothing is loaded lazily', () => {
    const files = bundle()
    delete files['assets/MapView-e5.js']
    expect(lazyOnly(files)).toEqual(new Set())
  })

  it('keeps a chunk the page and the lazy one both import', () => {
    const files = bundle()
    files['assets/shared-h8.js'] = { type: 'chunk', imports: [] }
    files['assets/index-a1.js'].imports = ['assets/shared-h8.js']
    files['assets/MapView-e5.js'].imports = ['assets/shared-h8.js']
    expect(lazyOnly(files)).not.toContain('assets/shared-h8.js')
  })

  it('follows a lazy chunk into the chunks it imports', () => {
    const files = bundle()
    files['assets/maplibre-i9.js'] = {
      type: 'chunk',
      imports: [],
      viteMetadata: imported(['assets/maplibre-j0.css']),
    }
    files['assets/maplibre-j0.css'] = { type: 'asset' }
    files['assets/MapView-e5.js'].imports = ['assets/maplibre-i9.js']
    expect(lazyOnly(files)).toContain('assets/maplibre-i9.js')
    expect(lazyOnly(files)).toContain('assets/maplibre-j0.css')
  })

  it('keeps CSS the page needs even when the lazy chunk imports it too', () => {
    const files = bundle()
    files['assets/MapView-e5.js'].viteMetadata?.importedCss.add(
      'assets/index-b2.css',
    )
    expect(lazyOnly(files)).not.toContain('assets/index-b2.css')
  })
})
