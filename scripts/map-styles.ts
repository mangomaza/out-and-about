import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PALETTES, restyle, type Style } from './restyle-map.ts'

const POSITRON = 'https://tiles.openfreemap.org/styles/positron'

// Run by hand when Positron changes, and the two files get committed, so the app never asks
// OpenFreeMap for a style (ADR-032)
async function main(outputDir: string) {
  const response = await fetch(POSITRON)
  if (!response.ok) {
    throw new Error(`OpenFreeMap answered ${response.status} for ${POSITRON}`)
  }
  const positron = (await response.json()) as Style
  await mkdir(outputDir, { recursive: true })
  for (const [look, palette] of Object.entries(PALETTES)) {
    const style = restyle(positron, palette)
    const path = join(outputDir, `${look}.json`)
    await writeFile(path, `${JSON.stringify(style, null, 2)}\n`)
    console.log(
      `Wrote ${path}, ${style.layers.length - 1} of Positron's ${positron.layers.length} layers, plus grass`,
    )
  }
}

const outputDir = process.argv[2]
if (!outputDir) {
  console.error('Usage: node scripts/map-styles.ts <folder>')
  process.exit(1)
}
await main(outputDir)
