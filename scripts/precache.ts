// What vite.config.ts needs from each file in Rollup's bundle. Vite adds the CSS and the assets a
// chunk imports as viteMetadata.
export interface BuiltFile {
  type: 'chunk' | 'asset'
  isEntry?: boolean
  isDynamicEntry?: boolean
  imports?: string[]
  viteMetadata?: {
    importedCss: Set<string>
    importedAssets: Set<string>
  }
}

function reachableFrom(
  starts: string[],
  bundle: Record<string, BuiltFile>,
): Set<string> {
  const seen = new Set<string>()
  const visit = (name: string) => {
    if (seen.has(name)) return
    seen.add(name)
    const file = bundle[name]
    if (file?.type !== 'chunk') return
    const { importedCss = [], importedAssets = [] } = file.viteMetadata ?? {}
    for (const next of [
      ...(file.imports ?? []),
      ...importedCss,
      ...importedAssets,
    ]) {
      visit(next)
    }
  }
  starts.forEach(visit)
  return seen
}

const chunksWhere = (
  bundle: Record<string, BuiltFile>,
  test: (file: BuiltFile) => boolean | undefined,
) =>
  Object.entries(bundle)
    .filter(([, file]) => file.type === 'chunk' && test(file))
    .map(([name]) => name)

// The files only an import() can reach, with the CSS and assets they bring, like the map. They're
// left out of the install, so they download the first time they're used and get cached then
// (ADR-032). Anything the page needs as it opens, or that no chunk imports, stays in.
export function lazyOnly(bundle: Record<string, BuiltFile>): Set<string> {
  const eager = reachableFrom(
    chunksWhere(bundle, ({ isEntry }) => isEntry),
    bundle,
  )
  const lazy = reachableFrom(
    chunksWhere(bundle, ({ isDynamicEntry }) => isDynamicEntry),
    bundle,
  )
  return new Set([...lazy].filter((name) => !eager.has(name)))
}
