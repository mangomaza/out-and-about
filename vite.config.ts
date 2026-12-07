import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { lazyOnly } from './scripts/precache.ts'

function filesIn(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
}

// Builds src/sw/sw.ts to sw.js at the site root, so its scope covers the app,
// and puts the list of files to cache at install at the top of it (ADR-010)
function serviceWorker(): Plugin {
  let root = ''
  let publicDir = ''
  return {
    name: 'out-and-about:service-worker',
    apply: 'build',
    // After Vite's own plugins, so index.html is in the bundle by generateBundle
    enforce: 'post',
    configResolved(config) {
      root = config.root
      publicDir = config.publicDir
    },
    buildStart() {
      const id = resolve(root, 'src/sw/sw.ts')
      this.emitFile({ type: 'chunk', id, fileName: 'sw.js' })
    },
    generateBundle(_options, bundle) {
      const worker = bundle['sw.js']
      if (worker?.type !== 'chunk') throw new Error('sw.js missing from build')
      // The map and MapLibre only load when the Map tab opens, so they get cached
      // then rather than at install, and a new build copies them from the old
      // build's cache when their names haven't changed (ADR-032)
      const lazy = lazyOnly(bundle)
      const later = [...lazy].sort()
      const built = Object.keys(bundle).filter(
        (name) => name !== 'sw.js' && !lazy.has(name),
      )
      // The page gets cached under the app's address, which is what the phone opens.
      // The place photos are too many to cache at install, so they're cached as
      // they're seen instead (ADR-011).
      const files = [...built, ...filesIn(publicDir)]
        .filter((name) => !name.startsWith('photos/'))
        .map((name) => (name === 'index.html' ? './' : name))
        .sort()
      // The hashed file names change with the code, so a new build gets a new cache
      const version = createHash('sha256')
        .update([...files, ...later].join('\n'))
        .digest('hex')
        .slice(0, 8)
      worker.code = `const __BUILD__ = ${JSON.stringify({ version, files, later })};\n${worker.code}`
    },
  }
}

export default defineConfig({
  base: '/out-and-about/',
  plugins: [react(), serviceWorker()],
  build: {
    rolldownOptions: {
      output: {
        // MapLibre gets a chunk of its own, which imports nothing from the app, so its name only
        // changes when MapLibre does and the service worker can keep it across deploys. Inside
        // the map's chunk it would get a new name with every deploy (ADR-032).
        codeSplitting: {
          groups: [{ name: 'maplibre', test: /node_modules[\\/]maplibre-gl/ }],
        },
      },
    },
    // MapLibre is about 1.1 MB minified, and only the Map tab loads it
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
})
