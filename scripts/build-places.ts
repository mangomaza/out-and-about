import { readFile, writeFile } from 'node:fs/promises'
import type { Place } from '../src/place.ts'
import { shippedPlaces } from './places.ts'

interface PlacesFile {
  generated: string
  attribution: string
  places: Place[]
}

async function main(inputPath: string, outputPath: string) {
  const raw = JSON.parse(await readFile(inputPath, 'utf8')) as PlacesFile
  if (!Array.isArray(raw.places)) {
    throw new Error(`${inputPath} has no places list`)
  }

  const places = shippedPlaces(raw.places)
  const text = JSON.stringify({ ...raw, places })
  await writeFile(outputPath, text)
  console.log(
    `Shipped ${places.length} of ${raw.places.length} places to ${outputPath} (${Math.round(text.length / 1024)} KB)`,
  )
}

const [inputPath, outputPath] = process.argv.slice(2)
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/build-places.ts <raw.json> <shipped.json>')
  process.exit(1)
}
await main(inputPath, outputPath)
