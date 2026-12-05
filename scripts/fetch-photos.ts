import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Place } from '../src/place.ts'
import { updatePhotos } from './wikimedia.ts'

// Runs after fetch-places.ts and writes photos.json and photos/ next to the places it read
const placesPath = process.argv[2]
if (!placesPath) {
  console.error('Usage: node scripts/fetch-photos.ts <places.json>')
  process.exit(1)
}
const { places } = JSON.parse(await readFile(placesPath, 'utf8')) as {
  places: Place[]
}
await updatePhotos(places, dirname(placesPath), fetch)
