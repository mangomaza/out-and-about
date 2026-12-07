import { distanceKm } from '../src/distance.ts'
import type { Place, Point } from '../src/place.ts'
import {
  type FileInfo,
  type UsablePhoto,
  checkPhoto,
  htmlToText,
} from './photos.ts'
import { isInsideRing } from './places.ts'

// How the pull job picks a photo for a place with no Wikidata photo from what a Commons search
// brings back (ADR-029). These rules come from a by-eye check of 209 picks on 7 Dec: a file has to
// name the place, since the nearest file on its own was the right place about one time in three,
// and 3% of the time near a café.

// A file from a search or a category, with where it was taken when it says
export interface FoundFile extends FileInfo {
  coords?: Point
}

// A file this close to the pin counts as taken there, and it's the search's radius for a place
// with no outline. 300 m found the most right photos without pulling in the next street.
const NEAR_M = 300
// The most nearcoord takes
const MAX_RADIUS_M = 10_000

// Maps, plans, logos, paintings and shots from the air or from space
const NOT_A_PHOTO =
  /\b(maps?|diagrams?|logos?|plans?|charts?|locator|coat of arms|flags?|screenshots?|posters?|newspapers?|documents?|aerial|satellite|drawings?|paintings?|illustrations?|ISS\d{3}-E|from the International Space Station)\b/i
// A thing at the place rather than the place, which only gets picked when there's nothing else
const SIGN =
  /\b(signs?|signage|plaques?|noticeboard|information board|interpretive|honour board|memorials?|monuments?|survey|installation|toilets?|clubrooms?|car park|railway station)\b/i
// A plant or an animal up close, which is most of a national park's category
const CLOSE_UP =
  /\b(flora|fauna|(wild)?flowers?|fruits?|habit|leaves|leaf|insects?|birds?|reptiles?|lizards?|frogs?|spiders?|fungi|mushrooms?|seeds?|orchids?|kangaroos?|animals?|wildlife|plants?|inaturalist|gbif|close-?ups?|macro)\b/i
// A category that's just a species, like Grevillea maxwellii or Pelecanus conspicillatus in Western
// Australia
const SPECIES = /^[A-Z][a-z]+ [a-z]{3,}( (in|of) .*)?$/

// Words that say what a place is rather than which one it is
const GENERIC = new Set(
  `park parks reserve reserves beach beaches lookout cafe coffee bar pub hotel tavern the and of
   at on in gardens garden memorial national regional nature walk trail track loop museum
   gallery art gelato gelateria ice cream lake bushland foreshore playground oval wa perth
   western australia shop kitchen house co espresso tea st street`.split(/\s+/),
)

// Lower case, accents off, and anything that isn't a letter or a digit as a space
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)

// The words that pick this place out, so Fremantle Park needs "fremantle" and Kings Park "kings".
// A name that's all generic words, like The Lookout, needs all of them.
function nameWords(name: string): string[] {
  const words = wordsOf(name)
  const distinctive = words.filter(
    (word) => !GENERIC.has(word) && word.length > 1,
  )
  return distinctive.length > 0 ? distinctive : words
}

const categoriesOf = (file: FoundFile) =>
  file.extmetadata.Categories?.value ?? ''

// The file's name, description and categories all count, since plenty of good photos are called
// something like IMG_2041.jpg and only say where in their description
function namesPlace(place: Place, file: FoundFile): boolean {
  const text = [
    file.title,
    htmlToText(file.extmetadata.ImageDescription?.value ?? ''),
    htmlToText(file.extmetadata.ObjectName?.value ?? ''),
    categoriesOf(file),
  ].join(' ')
  const words = new Set(wordsOf(text))
  return nameWords(place.name).every((word) => words.has(word))
}

const isInside = (point: Point, outline: Point[][] = []) =>
  outline.some((ring) => isInsideRing(point, ring))

const metresBetween = (place: Place, [lat, lon]: Point) =>
  distanceKm(place, { lat, lon }) * 1000

// Far enough to take in the whole of a park's outline, and 300 m round a pin
export function searchRadius(place: Place): number {
  const farthest = (place.outline ?? [])
    .flat()
    .reduce((most, point) => Math.max(most, metresBetween(place, point)), 0)
  return Math.round(Math.min(Math.max(NEAR_M, farthest), MAX_RADIUS_M))
}

// Commons' search finds files that mention the name and were taken within the radius, in one call.
// Only the name's letters, digits and apostrophes go in, so a name can't turn into search syntax.
export function searchFor(place: Place): string {
  const name = place.name.replace(/[^\p{L}\p{N}']+/gu, ' ').trim()
  return `${name} nearcoord:${searchRadius(place)}m,${place.lat},${place.lon}`
}

interface Candidate extends UsablePhoto {
  file: FoundFile
  metres?: number
  inside: boolean
  sign: boolean
  landscape: boolean
}

function candidatesFrom(
  place: Place,
  files: FoundFile[],
  avoid: Set<string>,
): Candidate[] {
  return files.flatMap((file) => {
    const checked = checkPhoto(file)
    const text = `${file.title} ${categoriesOf(file)}`
    const isCloseUp =
      CLOSE_UP.test(text) ||
      categoriesOf(file)
        .split('|')
        .some((category) => SPECIES.test(category))
    if (
      'dropped' in checked ||
      avoid.has(checked.photo.title) ||
      NOT_A_PHOTO.test(text) ||
      isCloseUp
    ) {
      return []
    }
    return [
      {
        ...checked,
        file,
        metres: file.coords ? metresBetween(place, file.coords) : undefined,
        inside: file.coords ? isInside(file.coords, place.outline) : false,
        sign: SIGN.test(text),
        landscape: file.width >= file.height,
      },
    ]
  })
}

const isLocated = (candidate: Candidate) =>
  candidate.inside || (candidate.metres ?? Infinity) <= NEAR_M

// The place itself rather than a sign at it, a landscape frame, and then the nearest
const byLooks = (a: Candidate, b: Candidate) =>
  Number(a.sign) - Number(b.sign) ||
  Number(b.landscape) - Number(a.landscape) ||
  (a.metres ?? Infinity) - (b.metres ?? Infinity)

// Last time's photo stays while it's still a candidate, so a photo that's been checked by eye
// doesn't swap for an unchecked one when the place gets looked up again
function best(
  ranked: Candidate[],
  previous: string | undefined,
): UsablePhoto | undefined {
  const pick = ranked.find(({ photo }) => photo.title === previous) ?? ranked[0]
  return pick && { photo: pick.photo, url: pick.url }
}

// Everything in a place's own Commons category is filed as that place, so it doesn't need the name.
// What it needs is to have been taken there, since a national park's category is mostly close-ups
// of what grows in it, and those are gone already.
export function pickFromCategory(
  place: Place,
  files: FoundFile[],
  avoid: Set<string>,
  previous?: string,
): UsablePhoto | undefined {
  const ranked = candidatesFrom(place, files, avoid).sort(
    (a, b) => Number(isLocated(b)) - Number(isLocated(a)) || byLooks(a, b),
  )
  return best(ranked, previous)
}

// A search answer only counts when the file names the place and was taken inside its outline or
// near its pin, and one inside the outline beats one that's only near
export function pickNearby(
  place: Place,
  files: FoundFile[],
  avoid: Set<string>,
  previous?: string,
): UsablePhoto | undefined {
  const ranked = candidatesFrom(place, files, avoid)
    .filter(isLocated)
    .filter((candidate) => namesPlace(place, candidate.file))
    .sort((a, b) => Number(b.inside) - Number(a.inside) || byLooks(a, b))
  return best(ranked, previous)
}
