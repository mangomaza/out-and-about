import { mkdir, readFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import type { Place } from '../src/place.ts'
import { CHECKED_PHOTOS } from './checked-photos.ts'
import {
  type LookupsFile,
  type StoredPhoto,
  CARD_ASPECT,
  checkedEntry,
  uncheckedPhotos,
} from './photos.ts'
import { placesThatShip } from './places.ts'
import { SKIPPED_PHOTOS } from './skipped-photos.ts'

// Contact sheets of the photos the search found that nobody's checked yet (ADR-029), for a quick
// look before they ship. Each tile shows the whole photo with the part the card shows left bright,
// and the place, its kind and the Commons file name under it. It prints each photo's line for
// checked-photos.ts, so the right ones get pasted in there and the wrong ones' file names go in
// skipped-photos.ts, which also makes the next pull look for another. Dev only, never in a deploy.

const TILE_WIDTH = 480
const PHOTO_HEIGHT = 360
const LABEL_HEIGHT = 72
const COLUMNS = 4
const ROWS = 5
const BACKGROUND = { r: 34, g: 34, b: 34, alpha: 1 }
const KIND_NAMES: Partial<Record<Place['kind'], string>> = {
  cafe: 'café',
  dessert: 'ice cream shop',
}

interface Waiting {
  number: number
  place: Place
  photo: StoredPhoto
}

const escapeXml = (text: string) =>
  text.replace(/[<>&'"]/g, (char) => `&#${char.codePointAt(0)};`)

const shorten = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most - 1)}…` : text

const describe = (place: Place) =>
  `${KIND_NAMES[place.kind] ?? place.kind} in ${place.suburb ?? 'nowhere named'}`

function label({ number, place, photo }: Waiting): Buffer {
  const lines = [
    { text: `${number}. ${place.name}`, size: 18, weight: 'bold' },
    { text: describe(place), size: 15, weight: 'normal' },
    { text: photo.title, size: 13, weight: 'normal' },
  ]
  const text = lines
    .map(
      ({ text, size, weight }, index) =>
        `<text x="8" y="${20 + index * 22}" font-family="sans-serif" font-size="${size}" font-weight="${weight}" fill="#eee">${escapeXml(shorten(text, 52))}</text>`,
    )
    .join('')
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_WIDTH}" height="${LABEL_HEIGHT}">${text}</svg>`,
  )
}

// Everything but the middle 4:3 gets dimmed, since that's all the deck's card shows (ADR-011,
// ADR-031)
async function photoTile(path: string): Promise<Buffer> {
  const { width = 1, height = 1 } = await sharp(path).metadata()
  const scale = Math.min(TILE_WIDTH / width, PHOTO_HEIGHT / height)
  const shown = { width: width * scale, height: height * scale }
  const crop = {
    width: Math.min(shown.width, shown.height * CARD_ASPECT),
    height: Math.min(shown.height, shown.width / CARD_ASPECT),
  }
  const left = (TILE_WIDTH - crop.width) / 2
  const top = (PHOTO_HEIGHT - crop.height) / 2
  const dim = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_WIDTH}" height="${PHOTO_HEIGHT}">
    <path d="M0 0H${TILE_WIDTH}V${PHOTO_HEIGHT}H0Z M${left} ${top}h${crop.width}v${crop.height}h${-crop.width}Z" fill="black" fill-opacity="0.5" fill-rule="evenodd"/>
  </svg>`
  return sharp(path)
    .resize(TILE_WIDTH, PHOTO_HEIGHT, {
      fit: 'contain',
      background: BACKGROUND,
    })
    .composite([{ input: Buffer.from(dim) }])
    .png()
    .toBuffer()
}

async function sheet(waiting: Waiting[], photosFolder: string, path: string) {
  const rows = Math.ceil(waiting.length / COLUMNS)
  const tiles = await Promise.all(
    waiting.map(async (item, index) => {
      const left = (index % COLUMNS) * TILE_WIDTH
      const top = Math.floor(index / COLUMNS) * (PHOTO_HEIGHT + LABEL_HEIGHT)
      return [
        {
          input: await photoTile(join(photosFolder, item.photo.file)),
          left,
          top,
        },
        { input: label(item), left, top: top + PHOTO_HEIGHT },
      ]
    }),
  )
  await sharp({
    create: {
      width: COLUMNS * TILE_WIDTH,
      height: rows * (PHOTO_HEIGHT + LABEL_HEIGHT),
      channels: 4,
      background: BACKGROUND,
    },
  })
    .composite(tiles.flat())
    .jpeg({ quality: 80 })
    .toFile(path)
}

async function main(placesPath: string, outFolder: string) {
  const folder = dirname(placesPath)
  const { places } = JSON.parse(await readFile(placesPath, 'utf8')) as {
    places: Place[]
  }
  const { lookups } = JSON.parse(
    await readFile(join(folder, 'photo-lookups.json'), 'utf8'),
  ) as LookupsFile
  const byId = new Map(placesThatShip(places).map((place) => [place.id, place]))
  const waiting = uncheckedPhotos(lookups, CHECKED_PHOTOS, SKIPPED_PHOTOS)
    .flatMap(({ placeId, photo }) => {
      const place = byId.get(placeId)
      return place ? [{ place, photo }] : []
    })
    .sort(
      (a, b) =>
        a.place.kind.localeCompare(b.place.kind) ||
        a.place.name.localeCompare(b.place.name),
    )
    .map((item, index) => ({ ...item, number: index + 1 }))

  await rm(outFolder, { recursive: true, force: true })
  if (waiting.length === 0) {
    console.log('Nothing waiting for a look')
    return
  }
  await mkdir(outFolder, { recursive: true })
  const perSheet = COLUMNS * ROWS
  for (let start = 0; start < waiting.length; start += perSheet) {
    const path = join(outFolder, `sheet-${start / perSheet + 1}.jpg`)
    await sheet(
      waiting.slice(start, start + perSheet),
      join(folder, 'photos'),
      path,
    )
    console.log(`Wrote ${path}`)
  }
  console.log(
    `\n${waiting.length} photos wait for a look. The right ones' lines go in scripts/checked-photos.ts:\n`,
  )
  for (const { number, place, photo } of waiting) {
    console.log(`${number}.`)
    console.log(`  // ${place.name}, ${describe(place)}`)
    console.log(`  ${JSON.stringify(checkedEntry(place.id, photo.title))},`)
  }
}

const [placesPath, outFolder] = process.argv.slice(2)
if (!placesPath || !outFolder) {
  console.error('Usage: node scripts/photo-sheet.ts <places.json> <out folder>')
  process.exit(1)
}
await main(placesPath, outFolder)
