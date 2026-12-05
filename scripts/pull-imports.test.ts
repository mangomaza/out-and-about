import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The pull job holds the token that can push to the data branch, so it never runs npm ci
// (deploy.yml). Anything its scripts import, all the way down, has to be Node's own or ours.
const PULL_SCRIPTS = ['scripts/fetch-places.ts', 'scripts/fetch-photos.ts']

const IMPORT = /^\s*import\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm

function packagesImportedBy(entry: string): string[] {
  const seen = new Set<string>()
  const packages = new Set<string>()
  const visit = (file: string) => {
    if (seen.has(file)) return
    seen.add(file)
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (specifier.startsWith('.')) visit(join(dirname(file), specifier))
      else if (!specifier.startsWith('node:')) packages.add(specifier)
    }
  }
  visit(resolve(entry))
  return [...packages]
}

describe('the weekly pull', () => {
  it.each(PULL_SCRIPTS)('runs %s without any npm packages', (script) => {
    expect(packagesImportedBy(script)).toEqual([])
  })
})
