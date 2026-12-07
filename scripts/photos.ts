import type { Photo, Place } from '../src/place.ts'

// Wikimedia only makes thumbnails at set widths (500, 960, 1280 and so on) and answers 400 to
// anything else. A card is about 350 CSS px wide on a 3x iPhone, and 500 looks soft there.
export const PHOTO_WIDTH = 960
// Anything narrower comes out blurry on the card, and is usually an old web-sized upload
const MIN_WIDTH = 800
// A panorama like Hyde Park's comes out 960 by 215, a thin strip on a card whatever it does with
// it. The widest that's left on the 6 Dec pull is 2:1.
const MAX_ASPECT = 2.5
// The deploy re-encodes each shipped photo to WebP at this quality (ADR-011). 20 was smaller, but
// it smeared dark leaves, and nearly every photo is a park. At 720 px, 35 kept the Norfolk pines and
// the canopy at Russell Square a little crisper than 30 for about 10% more.
export const WEBP_QUALITY = 35

// The deck card's photo is about 60% of a card that's about 350 CSS px wide, so it's close to 4:3
// on most phones, and object-fit: cover trims the rest (ADR-031). 720 px is a bit over 2x, which
// still looks sharp under the soft grade, and it's the width I wanted in the first place.
const SHIPPED_WIDTH = 720
export const CARD_ASPECT = 4 / 3

// The size the deploy crops and shrinks a photo to, from the middle. A photo narrower than 720
// isn't blown up.
export function shippedSize(width: number): { width: number; height: number } {
  const shipped = Math.min(width, SHIPPED_WIDTH)
  return { width: shipped, height: Math.round(shipped / CARD_ASPECT) }
}

// The settings are in the name, so changing them renames every photo and a phone that cached the
// old one (ADR-010) never keeps showing it
export const shippedFile = (file: string) =>
  file.replace(/\.jpg$/, `-4x3-${SHIPPED_WIDTH}-q${WEBP_QUALITY}.webp`)

// One photo on the data branch, keyed by the Wikidata id it came from in photos.json
export interface StoredPhoto extends Omit<Photo, 'src'> {
  // The Commons file name, which is what the skip list goes by
  title: string
  // The file under photos/ on the data branch
  file: string
}

export interface PhotosFile {
  generated: string
  photos: Record<string, StoredPhoto>
}

export interface Claim {
  rank: 'preferred' | 'normal' | 'deprecated'
  mainsnak: { datavalue?: { value: unknown } }
}

// Wikidata's own pick: a preferred image if there is one, else the first, never a deprecated one
export function imageOf(claims: Claim[] = []): string | undefined {
  const usable = claims.filter(
    (claim) =>
      claim.rank !== 'deprecated' &&
      typeof claim.mainsnak.datavalue?.value === 'string',
  )
  const best = usable.find((claim) => claim.rank === 'preferred') ?? usable[0]
  return best?.mainsnak.datavalue?.value as string | undefined
}

// What Commons' imageinfo gives back for one file, with the extmetadata this needs
export interface FileInfo {
  title: string
  mime: string
  width: number
  height: number
  sha1: string
  thumburl: string
  thumbwidth: number
  thumbheight: number
  descriptionurl: string
  extmetadata: Partial<Record<string, { value: string }>>
}

// Hidden spans, like the copy of "Unknown author" that some templates tuck in for screen readers
const HIDDEN = /<(\w+)[^>]*display:\s*none[^>]*>[\s\S]*?<\/\1>/gi
const LINE_BREAK = /<br\s*\/?>/gi
// Every other tag goes without a space, since Gnangarra's name is two links, "Gnan" and "garra"
const TAG = /<[^>]*>/g
const ENTITY = /&(#x[\da-f]+|#\d+|[a-z]+);/gi
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decode(entity: string, body: string): string {
  if (body[0] !== '#') return NAMED[body.toLowerCase()] ?? entity
  const isHex = body[1] === 'x' || body[1] === 'X'
  return String.fromCodePoint(
    parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10),
  )
}

// Commons' Artist is a bit of HTML, usually a link to the uploader's user page
export function htmlToText(html: string): string {
  return html
    .replace(HIDDEN, '')
    .replace(LINE_BREAK, ' ')
    .replace(TAG, '')
    .replace(ENTITY, decode)
    .replace(/\s+/g, ' ')
    .trim()
}

const UNKNOWN = /^unknown( author)?$/i

export function authorOf(artist: string | undefined): string | undefined {
  const text = htmlToText(artist ?? '').replace(/^User:/, '')
  return text && !UNKNOWN.test(text) ? text : undefined
}

// A footnote mark a template leaves in, like the [1] on John Forrest's
const FOOTNOTE = /\[\d+\]/g
// Sam Wilson puts his camera after his name, "Sam Wilson (taken with LG G3)"
const CAMERA = /\s*\(taken with [^)]*\)/i
// What the card's own "Photo:" already says, like "Photo: Nachoman-au" or "Photograph by Greg
// O'Beirne"
const PHOTO_LABEL = /^photo(?:graph)?(?::| by)\s*/i
// The maker of what's in the photo, like "Statue: Edgar Bertram Mackennal (1863 - 1931)"
const SCULPTOR = /\s+(?:statue|sculpture|sculptor):.*$/i

// The photographer's name on its own, since the card puts "Photo:" in front of it. The sculptor only
// comes off after a Photo: label that says which name is the photographer's, and a credit that
// would come out empty stays as it was, since CC BY and BY-SA need someone credited.
export function creditOf(author: string): string {
  const unmarked = author.replace(FOOTNOTE, '').replace(CAMERA, '').trim()
  const label = PHOTO_LABEL.exec(unmarked)?.[0]
  const name = label
    ? unmarked.slice(label.length).replace(SCULPTOR, '')
    : unmarked
  return name.trim() || author
}

// Commons' machine-readable licence code, like cc-by-sa-4.0, cc-by-2.5-au, cc0 or pd. NC and ND
// licences never match, since their codes go cc-by-nc and cc-by-nd, and nor does GFDL or anything
// Commons can't name.
const NEEDS_CREDIT = /^cc-by(-sa)?-\d/
const FREE_FOR_ALL = /^(cc0|pd)$/

// A file that passes, with the thumbnail link to download it from
export interface UsablePhoto {
  photo: StoredPhoto
  url: string
}

type Checked = UsablePhoto | { dropped: string }

export function checkPhoto(info: FileInfo): Checked {
  const meta = info.extmetadata
  const code = meta.License?.value.toLowerCase() ?? ''
  const needsCredit = NEEDS_CREDIT.test(code)
  const licence = meta.LicenseShortName?.value
  const licenceUrl = meta.LicenseUrl?.value
  const author = authorOf(meta.Artist?.value)

  if (info.mime !== 'image/jpeg') return { dropped: 'not a JPEG' }
  if (info.width < MIN_WIDTH) return { dropped: `under ${MIN_WIDTH} px wide` }
  if (info.width / info.height > MAX_ASPECT) return { dropped: 'a panorama' }
  if (!licence || (!needsCredit && !FREE_FOR_ALL.test(code))) {
    return { dropped: `licence not allowed (${code || 'none'})` }
  }
  if (needsCredit && !author) return { dropped: 'no author to credit' }
  if (needsCredit && !licenceUrl) return { dropped: 'no licence link' }

  // Commons sends the original when it's narrower than the thumbnail would be, but still gives
  // the thumbnail's size
  const isOriginal = info.width < info.thumbwidth
  const photo: StoredPhoto = {
    title: info.title.replace(/^File:/, ''),
    file: `${info.sha1}-${PHOTO_WIDTH}.jpg`,
    width: isOriginal ? info.width : info.thumbwidth,
    height: isOriginal ? info.height : info.thumbheight,
    author,
    licence,
    licenceUrl,
    source: info.descriptionurl,
  }
  return { photo, url: info.thumburl }
}

// The deploy's half. A photo belongs to the Wikidata item rather than one OpenStreetMap piece, so
// whichever piece the merge keeps gets it, as long as that piece has the tag.
export function withPhotos(
  places: Place[],
  photos: Record<string, StoredPhoto>,
  skipped: Set<string>,
): Place[] {
  return places.map((place) => {
    const stored: StoredPhoto | undefined = place.wikidata
      ? photos[place.wikidata]
      : undefined
    if (!stored || skipped.has(stored.title) || skipped.has(place.id)) {
      return place
    }
    return { ...place, photo: toPhoto(stored) }
  })
}

// The credit gets tidied here rather than in the pull, so a found photo's credit, which isn't
// looked up again for a year, gets it on the next deploy too
const toPhoto = (stored: StoredPhoto): Photo => ({
  src: `photos/${shippedFile(stored.file)}`,
  ...shippedSize(stored.width),
  author: stored.author && creditOf(stored.author),
  licence: stored.licence,
  licenceUrl: stored.licenceUrl,
  source: stored.source,
})

// What the pull job's photo search found for one shipped place, or didn't, and the day it looked
// (ADR-029)
export interface Lookup {
  checked: string
  photo?: StoredPhoto
  // The lookup itself went wrong, so it says nothing about the place and it gets another go next run
  failed?: true
}

export interface LookupsFile {
  generated: string
  lookups: Record<string, Lookup>
}

// How a photo goes on the allow-list in checked-photos.ts: the place it was checked for, then its
// Commons file name
export const checkedEntry = (placeId: string, title: string) =>
  `${placeId} ${title}`

// A photo the search found only ships once someone's looked at it on that place and put it on the
// allow-list, and never over a Wikidata photo. The skip list still wins, so a photo that turns out
// wrong can come off without finding its line in both lists.
export function withFoundPhotos(
  places: Place[],
  lookups: Record<string, Lookup>,
  checked: Set<string>,
  skipped: Set<string>,
): Place[] {
  return places.map((place) => {
    const stored = lookups[place.id]?.photo
    if (
      place.photo ||
      !stored ||
      skipped.has(stored.title) ||
      !checked.has(checkedEntry(place.id, stored.title))
    ) {
      return place
    }
    return { ...place, photo: toPhoto(stored) }
  })
}

// The found photos still waiting for a look, for the contact sheet
export function uncheckedPhotos(
  lookups: Record<string, Lookup>,
  checked: Set<string>,
  skipped: Set<string>,
): { placeId: string; photo: StoredPhoto }[] {
  return Object.entries(lookups).flatMap(([placeId, { photo }]) =>
    photo &&
    !skipped.has(photo.title) &&
    !checked.has(checkedEntry(placeId, photo.title))
      ? [{ placeId, photo }]
      : [],
  )
}

// One entry per line, sorted by key, so each week's commit on the data branch shows what changed
function oneALine(
  name: string,
  entries: Record<string, object>,
  generated: string,
): string {
  const lines = Object.keys(entries)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${JSON.stringify(entries[key])}`)
    .join(',\n')
  return `{"generated":"${generated}","${name}":{\n${lines}\n}}\n`
}

export const toPhotoLines = (
  photos: Record<string, StoredPhoto>,
  generated: string,
) => oneALine('photos', photos, generated)

export const toLookupLines = (
  lookups: Record<string, Lookup>,
  generated: string,
) => oneALine('lookups', lookups, generated)
