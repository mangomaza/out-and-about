import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { distanceKm, type LatLon } from '../src/distance.ts'
import { toPerthIso } from '../src/perth-time.ts'
import type { Suburb } from '../src/place.ts'
import { fetchFromAny, OVERPASS_URLS } from './overpass.ts'
import { poolQuery, publicPools, ringsOf } from './public-pools.ts'
import {
  PERTH_BBOX,
  isInPerth,
  isInsideRing,
  nearestSuburb,
  normalisedName,
  round,
  shippedSuburbs,
  suburbsIn,
  type OverpassElement,
} from './places.ts'

const { south, west, north, east } = PERTH_BBOX
const intersectionBox = '-31.94,115.86,-31.92,115.89'
const query = `[out:json][timeout:180][bbox:${south},${west},${north},${east}];
way[highway][name="Beaufort Street"](${intersectionBox})->.beaufort;
way[highway][name="Walcott Street"](${intersectionBox})->.walcott;
node(w.beaufort)(w.walcott);
out;
node[place~"^(city|suburb|town)$"][name];
out;
way[natural=coastline]->.coast;
(way[place~"^(island|islet)$"](around.coast:10);
 relation[place~"^(island|islet)$"](around.coast:10);
 way[tourism=zoo];relation[tourism=zoo];
 way[amenity~"^(school|kindergarten|childcare)$"];
 relation[amenity~"^(school|kindergarten|childcare)$"];);
out geom;
(nwr[leisure~"^(playground|dog_park|skate_park|indoor_play|bowling_alley|miniature_golf|amusement_arcade|escape_game|trampoline_park)$"];
 nwr[sport~"(^|;)(skateboard|skateboarding|tenpin)(;|$)"];
 nwr[amenity~"^(library|cinema|theatre|arts_centre|winery)$"][name];
 nwr[craft~"^(brewery|winery)$"][name];
 nwr[microbrewery=yes][name];
 nwr[tourism=wine_cellar][name];
 nwr[amenity~"^(pub|bar|restaurant|biergarten)$"][name~"Brewery|Winery|Brewpub|Taproom",i];);
out center meta;
${poolQuery}`

const historyQuery = `SELECT DISTINCT ?item ?point ?name ?end ?type WHERE {
  SERVICE wikibase:box {
    ?item wdt:P625 ?point .
    bd:serviceParam wikibase:cornerWest "Point(${west} ${south})"^^geo:wktLiteral ;
                    wikibase:cornerEast "Point(${east} ${north})"^^geo:wktLiteral .
  }
  ?item wdt:P1435 ?designation .
  ?article schema:about ?item ; schema:isPartOf ?site ; schema:name ?title .
  FILTER(STRENDS(STR(?site), ".wikipedia.org/"))
  OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) = "en") }
  OPTIONAL { ?item wdt:P576 ?end }
  OPTIONAL {
    ?item (wdt:P31|wdt:P366|wdt:P1435|wdt:P5817) ?class .
    ?class rdfs:label ?type . FILTER(LANG(?type) = "en")
  }
  BIND(COALESCE(?label, ?title) AS ?name)
} ORDER BY ?item ?point ?name`

const kinds = [
  'Playground',
  'Skate park',
  'Dog park',
  'History',
  'Library',
  'Cinema or stage',
  'Brewery or winery',
  'Play centre',
  'Pool',
] as const
type Kind = (typeof kinds)[number]
interface Candidate extends LatLon {
  id: string
  kind: Kind
  name: string
  suburb?: string
  restricted?: boolean
}

interface Binding {
  item: { value: string }
  point: { value: string }
  name: { value: string }
  end?: { value: string }
  type?: { value: string }
}

async function historyPlaces(): Promise<Candidate[]> {
  const params = new URLSearchParams({ query: historyQuery, format: 'json' })
  const response = await fetch(`https://query.wikidata.org/sparql?${params}`, {
    headers: {
      'User-Agent':
        'out-and-about (https://github.com/mangomaza/out-and-about)',
      Accept: 'application/sparql-results+json',
    },
    signal: AbortSignal.timeout(90_000),
  })
  if (!response.ok) throw new Error(`Wikidata answered ${response.status}`)
  const body = (await response.json()) as { results?: { bindings?: Binding[] } }
  const rows = body.results?.bindings
  if (!Array.isArray(rows) || !rows.length)
    throw new Error('Missing Wikidata history results')
  console.log(
    new Set(rows.map((row) => row.item.value)).size,
    'distinct heritage items before the trim',
  )
  return historyFrom(rows)
}

function restrictedHistory(name: string, types: string[]) {
  const classes = types.join(' | ')
  if (
    /\b(museum|open to the public|open to public)\b/i.test(classes) ||
    /\bmuseum\b/i.test(name)
  )
    return false
  if (
    /\b(house|housing|residential|home|residence|dwelling|villa|mansion|cottage|apartment|school|college|university|hospital|asylum|industrial|factory|warehouse|office building|power station|military|barracks|prison|private|closed to the public|inaccessible|abandoned|demolished)\b/i.test(
      classes,
    )
  )
    return true
  // Some items are just 'building' on Wikidata. A public venue such as a
  // town hall or opera house should not be treated as a private residence.
  return (
    /\b(school|college|university|hospital|asylum|residence|apartments?|villa|cottage|power station|warehouse|military base|ventilation stack)\b/i.test(
      name,
    ) ||
    (/\bhouse\b/i.test(name) &&
      !/\b(opera|court|parliament|round|customs) house\b/i.test(name))
  )
}

export function historyFrom(rows: Binding[]): Candidate[] {
  // Combine all uses first. A historic house can also be a museum.
  const types = new Map<string, string[]>()
  for (const { item, type } of rows) {
    if (type) {
      const labels = types.get(item.value) ?? []
      labels.push(type.value)
      types.set(item.value, labels)
    }
  }
  const seen = new Set<string>()
  return rows
    .filter((row) => !row.end)
    .filter(({ item, point }) => {
      const key = item.value + ' ' + point.value
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map(({ item, point, name }) => {
      const id = item?.value?.split('/').pop()
      const match = /^Point\(([-.\d]+) ([-.\d]+)\)$/.exec(point?.value)
      if (
        !id ||
        !/^Q[0-9]+$/.test(id) ||
        !match ||
        !name?.value ||
        !Number.isFinite(Number(match[1])) ||
        !Number.isFinite(Number(match[2]))
      )
        throw new Error('Incomplete Wikidata place')
      return {
        id,
        kind: 'History',
        name: name.value,
        ...(restrictedHistory(name.value, types.get(item.value) ?? []) && {
          restricted: true,
        }),
        lat: round(Number(match[2])),
        lon: round(Number(match[1])),
      }
    })
}

type Tags = Record<string, string>
// ADR-063 uses these tags for venues without hours. The app's filterUnlisted
// only knows the kinds that already ship.
const contacts = [
  'website',
  'contact:website',
  'phone',
  'contact:phone',
  'contact:facebook',
  'contact:instagram',
  'wikidata',
]

function kindOf(tags: Tags): Kind | undefined {
  const { leisure, amenity, name = '' } = tags
  const sports = tags.sport?.split(';') ?? []
  if (leisure === 'dog_park' && !/\bdog beach\b/i.test(name)) return 'Dog park'
  if (
    leisure === 'skate_park' ||
    sports.some((sport) => ['skateboard', 'skateboarding'].includes(sport))
  )
    return 'Skate park'
  if (leisure === 'playground' && tags.indoor !== 'yes') {
    if (/\b(bunnings|mcdonald's)\b/i.test(name)) return
    return 'Playground'
  }
  if (!name.trim()) return
  if (
    amenity === 'library' &&
    tags.building !== 'university' &&
    !/\b(toy|school|university|tafe|medical|little free|library box)\b/i.test(
      name,
    )
  )
    return 'Library'
  if (
    ['cinema', 'theatre'].includes(amenity) ||
    (amenity === 'arts_centre' && /\b(theatre|performing arts)\b/i.test(name))
  )
    return 'Cinema or stage'
  if (isBreweryOrWinery(tags)) return 'Brewery or winery'
  if (
    [
      'indoor_play',
      'bowling_alley',
      'miniature_golf',
      'amusement_arcade',
      'escape_game',
      'trampoline_park',
    ].includes(leisure) ||
    sports.includes('tenpin') ||
    (leisure === 'playground' &&
      tags.indoor === 'yes' &&
      tags.access !== 'customers')
  ) {
    if (/\b(play ?group|bowling club|playplace)\b/i.test(name)) return
    return 'Play centre'
  }
}

function isBreweryOrWinery(tags: Tags) {
  const { amenity, name, craft } = tags
  if (
    tags.office ||
    /\b(head office|corporate office|headquarters)\b/i.test(name)
  )
    return false
  const servesDrinks = ['pub', 'bar', 'restaurant', 'biergarten'].includes(
    amenity,
  )
  if (tags.tourism === 'wine_cellar') return true
  if (
    servesDrinks &&
    (tags.microbrewery === 'yes' ||
      /\b(brewery|winery|brewpub|taproom)\b/i.test(name))
  )
    return true
  return (
    ['brewery', 'winery'].includes(craft) &&
    (servesDrinks || Boolean(tags.opening_hours?.trim()))
  )
}

function isOutdoor(kind: Kind) {
  return kind === 'Playground' || kind === 'Skate park' || kind === 'Dog park'
}

function osmPlace(element: OverpassElement, date: string): Candidate[] {
  const { tags = {}, timestamp, center, type, id } = element
  const kind = kindOf(tags)
  const { lat, lon } = center ?? element
  if (
    !kind ||
    lat === undefined ||
    lon === undefined ||
    /^(private|no|members|members_only|permit|residents)$/.test(tags.access) ||
    tags.membership === 'required' ||
    /^(closed|off)$/i.test(tags.opening_hours?.trim())
  )
    return []
  const outdoor = isOutdoor(kind)
  if (outdoor && tags.access === 'customers') return []
  const years = kind === 'Brewery or winery' ? 7 : 4
  const cutoff = String(Number(date.slice(0, 4)) - years) + date.slice(4)
  if (
    !outdoor &&
    !tags.opening_hours?.trim() &&
    !contacts.some((key) => tags[key]?.trim()) &&
    (!timestamp || timestamp < cutoff)
  )
    return []
  return [
    {
      id: `${type}/${id}`,
      kind,
      name: tags.name?.trim() ?? '',
      lat: round(lat),
      lon: round(lon),
      suburb: tags['addr:suburb'],
    },
  ]
}

// Keep one visit when OSM has both a pin and an outline, or a separate
// enclosure for small dogs. Two businesses in the same building can be distinct.
function samePlace(first: Candidate, second: Candidate) {
  if (first.id === second.id) return true
  if (first.kind !== second.kind || first.kind === 'History') return false
  const km = distanceKm(first, second)
  if (km > 0.1) return false
  if (isOutdoor(first.kind) && km <= 0.03) return true
  const nameOf = (place: Candidate) =>
    normalisedName(place.name.replace(/\s*\((large|small) dogs\)$/i, ''))
  return !!first.name && nameOf(first) === nameOf(second)
}

function mappedPlaces(
  elements: OverpassElement[],
  history: Candidate[],
  date: string,
) {
  const blocked = elements
    .filter(
      ({ tags = {} }) =>
        tags.tourism === 'zoo' ||
        /^(island|islet)$/.test(tags.place) ||
        /^(school|kindergarten|childcare)$/.test(tags.amenity),
    )
    .flatMap(ringsOf)
  const candidates = [
    ...elements.flatMap((element) => osmPlace(element, date)),
    ...publicPools(elements, blocked),
    ...history,
  ]
  const kept: Candidate[] = []
  // A named pin wins over a nearby unnamed one.
  candidates.sort(
    (a, b) => Number(!a.name) - Number(!b.name) || a.id.localeCompare(b.id),
  )
  for (const place of candidates) {
    if (
      !isInPerth(place) ||
      blocked.some((ring) => isInsideRing([place.lat, place.lon], ring))
    )
      continue
    if (kept.some((other) => samePlace(place, other))) continue
    kept.push(place)
  }
  return kept
}

export function countPlaces(
  elements: OverpassElement[],
  history: Candidate[],
  date: string,
) {
  const mapped = mappedPlaces(elements, history, date)
  return {
    places: mapped.filter((place) => !place.restricted),
    droppedHistory: mapped.filter((place) => place.restricted),
  }
}

function originsOf(elements: OverpassElement[], suburbs: Suburb[]) {
  // Suburbs and pool features also come back without edit dates.
  const crossings = elements.filter(
    (element) =>
      element.type === 'node' &&
      !element.timestamp &&
      !element.tags?.place &&
      !element.tags?.leisure &&
      element.lat !== undefined &&
      element.lon !== undefined,
  )
  if (!crossings.length)
    throw new Error('Missing Beaufort and Walcott intersection')
  const mean = (key: 'lat' | 'lon') =>
    round(
      crossings.reduce((sum, point) => sum + Number(point[key]), 0) /
        crossings.length,
    )
  return [
    { name: 'Mount Lawley', lat: mean('lat'), lon: mean('lon') },
    ...['Morley', 'Armadale', 'Fremantle', 'Joondalup', 'Rockingham'].map(
      (name) => {
        const suburb = suburbs.find((suburb) => suburb.name === name)
        if (!suburb) throw new Error(`Missing suburb ${name}`)
        return suburb
      },
    ),
  ]
}

function report(places: Candidate[], origins: Suburb[], suburbs: Suburb[]) {
  console.table(origins)
  console.log('Each pair is within 2 km / 15 km')
  console.log(
    ['Kind', 'Perth', ...origins.map((origin) => origin.name)].join(' | '),
  )
  for (const kind of kinds) {
    const all = places.filter((place) => place.kind === kind)
    const counts = origins.map((origin) => {
      const distances = all.map((place) => distanceKm(origin, place))
      return [2, 15]
        .map((radius) => distances.filter((km) => km <= radius).length)
        .join(' / ')
    })
    console.log(
      [kind, all.length, ...counts].join(' | '),
      all.length < 20 ? 'Thin' : '',
    )
    // Stable across changes to the order the two endpoints return.
    const samples = all
      .filter((place) => place.name)
      .map((place) => ({
        place,
        key: createHash('sha256').update(place.id).digest('hex'),
      }))
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, 5)
    console.log(
      samples
        .map(
          ({ place }) =>
            `${place.name} (${place.suburb || nearestSuburb(place, suburbs)})`,
        )
        .join(', '),
    )
  }
}

if (import.meta.main) {
  const elements = await fetchFromAny(query, OVERPASS_URLS, fetch)
  const suburbs = shippedSuburbs(suburbsIn(elements))
  const origins = originsOf(elements, suburbs)
  await pause(1000)
  const history = await historyPlaces()
  const date = toPerthIso(new Date()).slice(0, 10)
  console.log(
    date,
    new Set(history.map((place) => place.id)).size,
    'heritage items without an end date',
  )
  const { places, droppedHistory } = countPlaces(elements, history, date)
  console.log(
    'History after map checks',
    places.filter((place) => place.kind === 'History').length +
      droppedHistory.length,
    'dropped by type',
    droppedHistory.length,
  )
  report(places, origins, suburbs)
  console.log('All pools')
  for (const place of places
    .filter((place) => place.kind === 'Pool')
    .sort((a, b) => a.name.localeCompare(b.name))) {
    console.log(
      [
        place.name,
        place.suburb || nearestSuburb(place, suburbs),
        place.id,
        place.lat,
        place.lon,
      ].join(' | '),
    )
  }
}
