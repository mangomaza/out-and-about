import { NEEDS_HOURS } from '../src/hours.ts'
import { distanceKm, type LatLon } from '../src/distance.ts'
import {
  FACILITIES,
  GROUP_OF,
  type Facility,
  type Kind,
  type Place,
  type Point,
  type Suburb,
} from '../src/place.ts'
import { isGoodPark, parkHectares } from './park-filter.ts'
import { SIDE_TRIP_ROLES, walkOf } from './walks.ts'

// The metro area, Two Rocks in the north to Singleton in the south, and out to the hills. The
// west edge sits between the coast at Two Rocks (115.561) and the east end of Rottnest (115.559),
// and the south edge between Singleton and Madora Bay, which is Mandurah.
export const PERTH_BBOX = {
  south: -32.46,
  west: 115.56,
  north: -31.45,
  east: 116.2,
}

interface OverpassMember {
  type: 'node' | 'way' | 'relation'
  role: string
  geometry?: LatLon[]
}

export interface OverpassElement {
  // sea_beach is one the query makes up to mark a named beach on the coast (ADR-028)
  type: 'node' | 'way' | 'relation' | 'sea_beach'
  id: number
  timestamp?: string
  lat?: number
  lon?: number
  center?: LatLon
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number }
  geometry?: LatLon[]
  members?: OverpassMember[]
  tags?: Record<string, string>
}

// The cuisines that make a café, restaurant or takeaway a sweet treat when they come first, and the
// word its label uses. Ice cream and gelato are what the kind's called already (ADR-039).
const SWEET_CUISINES = new Map([
  ['dessert', 'dessert'],
  ['ice_cream', 'ice cream'],
  ['gelato', 'ice cream'],
  ['frozen_yogurt', 'frozen yoghurt'],
  ['bubble_tea', 'bubble tea'],
  ['donut', 'doughnuts'],
  ['cake', 'cakes'],
  ['crepe', 'crêpes'],
  ['waffle', 'waffles'],
  ['pancake', 'pancakes'],
  ['churro', 'churros'],
])

const SWEET_SHOPS = new Map([
  ['ice_cream', 'ice cream'],
  ['pastry', 'cakes'],
  ['chocolate', 'chocolate'],
])

const SERVES_FOOD = ['cafe', 'restaurant', 'fast_food']

// Where a restaurant's food is from, which is its label on its own, like "Thai". The fork and knife
// icon already says it's food, and with "food" or "restaurant" on the end 16 of these went onto two
// lines beside Share and Apple Maps at 375 px.
const FOOD_FROM = [
  'Afghan',
  'African',
  'American',
  'Argentinian',
  'Asian',
  'Australian',
  'Bhutanese',
  'Brazilian',
  'British',
  'Burmese',
  'Cambodian',
  'Cantonese',
  'Caribbean',
  'Chinese',
  'Ethiopian',
  'Filipino',
  'French',
  'German',
  'Greek',
  'Indian',
  'Indonesian',
  'Irish',
  'Italian',
  'Japanese',
  'Korean',
  'Lebanese',
  'Malaysian',
  'Mediterranean',
  'Mexican',
  'Middle Eastern',
  'Mongolian',
  'Moroccan',
  'Nepalese',
  'Pakistani',
  'Persian',
  'Peruvian',
  'Portuguese',
  'Russian',
  'Sichuan',
  'Spanish',
  'Sri Lankan',
  'Taiwanese',
  'Thai',
  'Turkish',
  'Vietnamese',
]

// What a restaurant's label says it serves, by OpenStreetMap's cuisine, written the way it reads in
// the middle of a sentence: where the food's from, or a dish. Cuisines like international, regional
// or fine dining aren't here, since they don't say what's on the plate, so the label stays Restaurant.
const RESTAURANT_CUISINES = new Map<string, string>([
  ...FOOD_FROM.map((from): [string, string] => [
    from.toLowerCase().replace(' ', '_'),
    from,
  ]),
  ['pizza', 'pizza'],
  ['burger', 'burgers'],
  ['sushi', 'sushi'],
  ['ramen', 'ramen'],
  ['noodle', 'noodles'],
  ['dumpling', 'dumplings'],
  ['dim_sum', 'yum cha'],
  ['chicken', 'chicken'],
  ['fried_chicken', 'fried chicken'],
  ['seafood', 'seafood'],
  ['fish_and_chips', 'fish and chips'],
  ['barbecue', 'barbecue'],
  ['bbq', 'barbecue'],
  ['steak_house', 'steakhouse'],
  ['pasta', 'pasta'],
  ['kebab', 'kebabs'],
  ['tapas', 'tapas'],
  ['curry', 'curry'],
  ['hot_pot', 'hot pot'],
  ['vegetarian', 'vegetarian'],
  ['vegan', 'vegan'],
])

// Like a sweet treat, a restaurant goes by its first cuisine, so "japanese;sushi" is Japanese
function cuisineOf(tags: Record<string, string>): string | undefined {
  const firstCuisine = (tags.cuisine ?? '').split(';')[0].trim()
  return RESTAURANT_CUISINES.get(firstCuisine)
}

// What a sweet treat place sells, or nothing when it isn't one. A café, restaurant or takeaway only
// goes by its first cuisine, so "coffee_shop;cake" stays a café and "moroccan;cake" a restaurant.
// Otherwise a café's a café, and the rest goes the way it always has, so an ice cream shop that
// also does bubble tea is still ice cream.
function sweetTreatOf(tags: Record<string, string>): string | undefined {
  const firstCuisine = (tags.cuisine ?? '').split(';')[0].trim()
  const cuisine = SWEET_CUISINES.get(firstCuisine)
  if (SERVES_FOOD.includes(tags.amenity ?? '') && cuisine) return cuisine
  if (tags.amenity === 'cafe') return undefined
  if (tags.amenity === 'ice_cream') return 'ice cream'
  return SWEET_SHOPS.get(tags.shop ?? '')
}

export function buildQuery(bbox: typeof PERTH_BBOX): string {
  const box = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`
  // Parks and nature reserves come out with their full outline for the size filter, and zoos and
  // islands in the sea for the rule that drops what's on them. Unnamed beaches only count on the
  // coast, so river sand at Applecross and Como stays out, and they come with their outline for
  // the beach size filter. Named beaches that touch the coast come out again as a made-up
  // sea_beach with just the id, so the trim knows the sea's forecast is about them and not the
  // river or a lake (ADR-028). Walking trails come with their ways for the length, shape and start,
  // and the car parks near them for the start (ADR-027). The suburbs and towns name the unnamed
  // beaches and go on every place for its maps links, along with Perth itself, which OpenStreetMap
  // maps as a city. Zoo outlines get their own statement for edit dates
  // like the venues below (ADR-063). Playgrounds, dog parks, toilets, barbecues, shelters, taps
  // and showers go to the park they're in or the beach they're by (ADR-024, ADR-033). Everything
  // else just needs a point. A takeaway only counts when its first cuisine is sweet (ADR-039).
  const sweet = [...SWEET_CUISINES.keys()].join('|')
  return `[out:json][timeout:180][bbox:${box}];
(way[leisure=park][name];relation[leisure=park][name];
way[leisure=nature_reserve][name];relation[leisure=nature_reserve][name];);
out geom;
(way[tourism=zoo];relation[tourism=zoo];);
out geom meta;
way[natural=coastline]->.coast;
(way[place~"^(island|islet)$"](around.coast:10);
relation[place~"^(island|islet)$"](around.coast:10);
way[natural=beach][!name](around.coast:50);
relation[natural=beach][!name](around.coast:50););
out geom;
nwr[natural=beach][name](around.coast:100);
convert sea_beach ::id = id(), osm_type = type();
out;
relation[route~"^(hiking|foot|walking)$"][name]->.routes;
.routes out geom;
way(r.routes)->.routeWays;
nwr[amenity=parking](around.routeWays:150);
out center;
node[place~"^(city|suburb|town)$"][name];
out;
(node[tourism=viewpoint][name];
node[natural=beach][name];way[natural=beach][name];relation[natural=beach][name];
nwr[amenity~"^(cafe|ice_cream|bar|pub|restaurant|marketplace)$"][name];
nwr[shop~"^(ice_cream|pastry|chocolate)$"][name];
nwr[amenity=fast_food][cuisine~"^(${sweet})(;|$)"][name];
nwr[tourism~"^(museum|gallery|aquarium)$"][name];
node[tourism=zoo][name];
nwr[tourism=artwork][name];);
out center meta;
(nwr[leisure~"^(playground|dog_park)$"];
nwr[amenity~"^(toilets|bbq|shelter|drinking_water|shower)$"];);
out center;`
}

const ART_TYPES = ['sculpture', 'statue', 'mural', 'installation']

function kindOf(tags: Record<string, string>): Kind | undefined {
  if (tags.tourism === 'artwork') {
    const type = tags.artwork_type ?? ''
    if ('shop' in tags || 'amenity' in tags || !ART_TYPES.includes(type))
      return undefined
    return tags.name?.trim() ? 'art' : undefined
  }
  if (tags.leisure === 'park') return 'park'
  // Bushland reserves like Bold Park are where people go for a walk (ADR-003)
  if (tags.leisure === 'nature_reserve') return 'walk'
  if (tags.tourism === 'viewpoint') return 'lookout'
  if (tags.natural === 'beach') return 'beach'
  if (['hiking', 'foot', 'walking'].includes(tags.route ?? '')) return 'walk'
  if (sweetTreatOf(tags)) return 'dessert'
  if (tags.amenity === 'cafe') return 'cafe'
  if (tags.amenity === 'bar' || tags.amenity === 'pub') return 'bar'
  if (tags.tourism === 'museum') return 'museum'
  if (tags.tourism === 'gallery') return 'gallery'
  if (tags.amenity === 'restaurant') return 'restaurant'
  if (tags.amenity === 'marketplace') return 'market'
  if (tags.tourism === 'zoo') return 'zoo'
  if (tags.tourism === 'aquarium') return 'aquarium'
  return undefined
}

export const round = (value: number) => Math.round(value * 1e5) / 1e5

const toPoint = ({ lat, lon }: LatLon): Point => [round(lat), round(lon)]

function positionOf(element: OverpassElement): LatLon | undefined {
  if (element.lat !== undefined && element.lon !== undefined) {
    return { lat: element.lat, lon: element.lon }
  }
  if (element.center) return element.center
  if (element.bounds) {
    const { minlat, minlon, maxlat, maxlon } = element.bounds
    return { lat: (minlat + maxlat) / 2, lon: (minlon + maxlon) / 2 }
  }
  return undefined
}

const samePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]

// A multipolygon's outer edge can be split across several ways, in any order and direction
export function joinRings(segments: Point[][]): Point[][] {
  const remaining = segments.filter((segment) => segment.length > 1)
  const rings: Point[][] = []

  for (let first = remaining.shift(); first; first = remaining.shift()) {
    const ring = [...first]
    while (!samePoint(ring[0], ring[ring.length - 1])) {
      const end = ring[ring.length - 1]
      const next = remaining.findIndex(
        (segment) =>
          samePoint(segment[0], end) ||
          samePoint(segment[segment.length - 1], end),
      )
      if (next === -1) break
      const [segment] = remaining.splice(next, 1)
      const forwards = samePoint(segment[0], end) ? segment : segment.reverse()
      ring.push(...forwards.slice(1))
    }
    if (samePoint(ring[0], ring[ring.length - 1])) rings.push(ring)
  }
  return rings
}

function outlineOf(element: OverpassElement): Point[][] {
  if (element.geometry) return joinRings([element.geometry.map(toPoint)])
  const outerWays = (element.members ?? []).filter(
    (member) => member.type === 'way' && member.role !== 'inner',
  )
  return joinRings(outerWays.map((way) => (way.geometry ?? []).map(toPoint)))
}

// Alfred Cove Nature Reserve is bird habitat with access=no, and a path only runs past it
const isClosed = (tags: Record<string, string>) =>
  tags.access === 'private' || tags.access === 'no'

// WA maps its suburbs as place=suburb points, Yanchep, Two Rocks and Rockingham as towns, and
// Perth's CBD as the one city. Without it the CBD's cafés searched as Northbridge, which for a
// chain like Dôme opens a different one.
export const suburbsIn = (elements: OverpassElement[]): Suburb[] =>
  elements.flatMap(({ tags = {}, lat, lon }) =>
    /^(city|suburb|town)$/.test(tags.place ?? '') &&
    tags.name &&
    lat !== undefined &&
    lon !== undefined
      ? [{ name: tags.name, lat, lon }]
      : [],
  )

export function nearestSuburb(position: LatLon, suburbs: Suburb[]) {
  if (suburbs.length === 0) return undefined
  return suburbs.reduce((nearest, suburb) =>
    distanceKm(position, suburb) < distanceKm(position, nearest)
      ? suburb
      : nearest,
  ).name
}

// "Safety Bay Beach", but Burns Beach and Kwinana Beach are beach names already
const beachNameNear = (suburb: string) =>
  /\bBeach$/.test(suburb) ? suburb : `${suburb} Beach`

// What the rest of the pull says about a place
interface Around {
  suburbs: Suburb[]
  // Named beaches on the coast, by id (ADR-028)
  seaBeaches: Set<string>
  // Near the walking trails (ADR-027)
  carParks: Point[]
}

const seaBeachesIn = (elements: OverpassElement[]) =>
  new Set(
    elements
      .filter(({ type }) => type === 'sea_beach')
      .map(({ id, tags = {} }) => `${tags.osm_type}/${id}`),
  )

// Only the ones anyone can park in, the same as a place
const carParksIn = (elements: OverpassElement[]): Point[] =>
  elements.flatMap((element) => {
    const tags = element.tags ?? {}
    const position = positionOf(element)
    return tags.amenity === 'parking' && position && !isClosed(tags)
      ? [toPoint(position)]
      : []
  })

const routeWaysOf = (element: OverpassElement): Point[][] =>
  (element.members ?? [])
    .filter(
      ({ type, role }) => type === 'way' && !SIDE_TRIP_ROLES.includes(role),
    )
    .map(({ geometry = [] }) => geometry.map(toPoint))

function toPlace(element: OverpassElement, around: Around): Place | undefined {
  const tags = element.tags ?? {}
  const kind = kindOf(tags)
  const position = positionOf(element)
  if (!kind || !position || isClosed(tags)) return undefined
  const needsHours = NEEDS_HOURS.includes(kind)
  const suburb = nearestSuburb(position, around.suburbs)
  let name = tags.name
  if (!name && kind === 'beach' && suburb) name = beachNameNear(suburb)
  if (!name) return undefined

  const place: Place = {
    id: `${element.type}/${element.id}`,
    kind,
    name,
    lat: round(position.lat),
    lon: round(position.lon),
  }
  if (tags.wikipedia) place.wikipedia = tags.wikipedia
  if (tags.wikidata) place.wikidata = tags.wikidata
  if (suburb) place.suburb = suburb
  if (needsHours && tags.opening_hours) place.openingHours = tags.opening_hours
  if (needsHours && tags.fee) place.fee = tags.fee
  // Ice cream's what the label says already
  const treat = kind === 'dessert' ? sweetTreatOf(tags) : undefined
  if (treat && treat !== 'ice cream') place.treat = treat
  const cuisine = kind === 'restaurant' ? cuisineOf(tags) : undefined
  if (cuisine) place.cuisine = cuisine
  // A pub's still a bar for the rounds and the chips, but its label says Pub (ADR-003)
  if (tags.amenity === 'pub') place.pub = true
  if (
    tags.leisure === 'park' ||
    tags.leisure === 'nature_reserve' ||
    (kind === 'beach' && !tags.name)
  ) {
    place.outline = outlineOf(element)
  }
  if (!tags.name) place.unnamed = true
  // The query only finds unnamed beaches on the coast, so they're all on the sea
  if (kind === 'beach' && (!tags.name || around.seaBeaches.has(place.id))) {
    place.sea = true
  }
  if (tags.route) {
    const walk = walkOf(routeWaysOf(element), tags, around.carParks)
    if (walk) place.walk = walk
  }
  return place
}

// Ray casting: a point is inside if a line out from it crosses the ring an odd number of times
export function isInsideRing([lat, lon]: Point, ring: Point[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [latI, lonI] = ring[i]
    const [latJ, lonJ] = ring[j]
    const crosses =
      latI > lat !== latJ > lat &&
      lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI
    if (crosses) inside = !inside
  }
  return inside
}

const isIsland = ({ tags = {} }: OverpassElement) =>
  /^(island|islet)$/.test(tags.place ?? '')

const keyOf = ({ type, id }: OverpassElement) => `${type}/${id}`

// The query asks for islands that touch the coastline in a statement of their own, and Overpass
// prints an element again for every statement that finds it. So a reserve on a sea island, like
// Carnac Island, comes out twice, once with the reserves and once with the islands, while a river
// island like Kuljak only comes out once, as a park. An island with no park or reserve tag can only
// have come from the islands. None of that leans on natural=coastline, which a multipolygon island
// like Garden Island only has on its member ways.
export function seaIslandsIn(elements: OverpassElement[]): OverpassElement[] {
  const islands = elements.filter(isIsland)
  const timesSeen = new Map<string, number>()
  for (const island of islands) {
    timesSeen.set(keyOf(island), (timesSeen.get(keyOf(island)) ?? 0) + 1)
  }
  return islands.filter(
    (island) =>
      kindOf(island.tags ?? {}) === undefined ||
      (timesSeen.get(keyOf(island)) ?? 0) > 1,
  )
}

const isInsideAny = (point: Point, rings: Point[][]) =>
  rings.some((ring) => isInsideRing(point, ring))

// Perth Zoo tags its enclosures as viewpoints, and its exhibits as zoos, and has a nature reserve
// and a dozen sculptures inside it, and a zoo costs money and shuts at night. Penguin Island and
// Carnac Island need a boat and Garden Island is a naval base. So nothing inside a zoo, apart from
// the zoo itself, or on an island out in the sea counts. A strip of sand round an island's edge,
// or a reserve made of a few islets, can have its pin out in the water, so a corner of the outline
// on an island is enough. Zoos only go by the pin, since a park next door can share the zoo's
// fence line.
export function toPlaces(elements: OverpassElement[]): Place[] {
  const zoos = elements
    .filter(({ tags = {} }) => tags.tourism === 'zoo')
    .map((zoo) => ({ id: keyOf(zoo), rings: outlineOf(zoo) }))
  const seaIslands = seaIslandsIn(elements).flatMap(outlineOf)
  const isOffLimits = (place: Place) => {
    const pin: Point = [place.lat, place.lon]
    const corners = place.outline?.flat() ?? []
    return (
      zoos.some(
        ({ id, rings }) => id !== place.id && isInsideAny(pin, rings),
      ) || [pin, ...corners].some((point) => isInsideAny(point, seaIslands))
    )
  }

  const around: Around = {
    suburbs: suburbsIn(elements),
    seaBeaches: seaBeachesIn(elements),
    carParks: carParksIn(elements),
  }

  return elements
    .map((element) => toPlace(element, around))
    .filter((place) => place !== undefined)
    .filter((place) => !isOffLimits(place))
    .sort((a, b) => a.id.localeCompare(b.id))
}

const CONTACT_TAGS = [
  'website',
  'contact:website',
  'phone',
  'contact:phone',
  'contact:facebook',
  'contact:instagram',
  'wikidata',
]

// Run after All the Places has filled in hours. Keep the edit dates and contact
// details in the Overpass response, out of the saved places (ADR-063).
export function filterUnlisted(
  places: Place[],
  elements: OverpassElement[],
  pullDate: string,
) {
  const byId = new Map<string, OverpassElement>()
  for (const element of elements) {
    // An element can also come back in a statement without metadata.
    const id = keyOf(element)
    if (element.timestamp || !byId.has(id)) byId.set(id, element)
  }
  // Compare ISO calendar dates so an edit anywhere on the cutoff day counts.
  const yearsAgo = (years: number) =>
    `${Number(pullDate.slice(0, 4)) - years}${pullDate.slice(4)}`
  const food = yearsAgo(7)
  const culture = yearsAgo(4)
  const kept: Place[] = []
  const dropped: Place[] = []
  for (const place of places) {
    const { kind, id, openingHours } = place
    const element = byId.get(id)
    const cutoff = GROUP_OF[kind] === 'food and drink' ? food : culture
    if (
      !NEEDS_HOURS.includes(kind) ||
      openingHours ||
      id.startsWith('atp/') ||
      CONTACT_TAGS.some((tag) => element?.tags?.[tag]?.trim()) ||
      (element?.timestamp && element.timestamp >= cutoff)
    ) {
      kept.push(place)
    } else {
      dropped.push(place)
    }
  }
  return { kept, dropped }
}

// A playground, dog park, toilet, barbecue, shelter, tap or shower from the pull, which the trim
// gives to the park it's in or the beach it's by (ADR-024, ADR-033)
export interface FacilityPoint {
  id: string
  facility: Facility
  lat: number
  lon: number
}

// A bus stop or a carport is a shelter too, but not shade you'd go to a park for
const NOT_SHADE = ['public_transport', 'parking']

function facilityOf(tags: Record<string, string>): Facility | undefined {
  if (tags.leisure === 'playground') return 'playground'
  if (tags.leisure === 'dog_park') return 'dog_park'
  if (tags.amenity === 'toilets') {
    return /^(yes|designated)$/.test(tags.wheelchair ?? '')
      ? 'accessible_toilets'
      : 'toilets'
  }
  if (tags.amenity === 'bbq') return 'bbq'
  if (tags.amenity === 'shelter') {
    return NOT_SHADE.includes(tags.shelter_type ?? '') ? undefined : 'shade'
  }
  if (tags.amenity === 'drinking_water') return 'drinking_water'
  if (tags.amenity === 'shower') return 'showers'
  return undefined
}

// One tagged private or no, like a school's playground, doesn't count, the same as a place
export const facilitiesIn = (elements: OverpassElement[]): FacilityPoint[] =>
  elements
    .flatMap((element) => {
      const tags = element.tags ?? {}
      const facility = facilityOf(tags)
      const position = positionOf(element)
      if (!facility || !position || isClosed(tags)) return []
      const [lat, lon] = toPoint(position)
      return [{ id: keyOf(element), facility, lat, lon }]
    })
    .sort((a, b) => a.id.localeCompare(b.id))

export const isInPerth = ({ lat, lon }: LatLon) =>
  lat >= PERTH_BBOX.south &&
  lat <= PERTH_BBOX.north &&
  lon >= PERTH_BBOX.west &&
  lon <= PERTH_BBOX.east

const SAME_PLACE_KM = 4
const TOUCHING_KM = 0.05
// A café can be mapped as a point and as its building, but chains have branches a kilometre apart,
// and two statues across town can have the same name
const SAME_VENUE_KM = 0.1

const isOneSpot = (kind: Kind) => NEEDS_HOURS.includes(kind) || kind === 'art'

const isReserve = (place: Place) =>
  place.kind === 'walk' && place.outline !== undefined

// A park and a nature reserve with the same name are usually the same ground (Bold Park)
const isSameSort = (a: Place, b: Place) =>
  a.kind === b.kind ||
  (a.kind === 'park' && isReserve(b)) ||
  (b.kind === 'park' && isReserve(a))

// The closest pair of outline corners, which is close enough for pieces that share an edge
function outlineGapKm(a: Place, b: Place): number {
  let gap = Infinity
  for (const [lat, lon] of a.outline?.flat() ?? []) {
    for (const [otherLat, otherLon] of b.outline?.flat() ?? []) {
      gap = Math.min(
        gap,
        distanceKm({ lat, lon }, { lat: otherLat, lon: otherLon }),
      )
    }
  }
  return gap
}

function isSamePlace(a: Place, b: Place): boolean {
  if (!isSameSort(a, b)) return false
  const km = distanceKm(a, b)
  if (isOneSpot(a.kind)) return km <= SAME_VENUE_KM
  return km <= SAME_PLACE_KM || outlineGapKm(a, b) <= TOUCHING_KM
}

const hectaresOf = (place: Place) =>
  place.outline ? parkHectares(place.outline) : 0

// OpenStreetMap often has one place several times (Sorrento Beach three times) or splits a big
// park into pieces (Whiteman Park in three), so same-name places that chain together become one.
// A park beats a reserve whatever their sizes, and a real name beats one made up from a suburb, so
// the Warnbro Beach someone named stays put. Then the biggest piece wins, so Munday Swamp's link
// goes to the main swamp and not an offcut. Pieces the same size keep the first by id. A kept
// piece with no Wikidata id takes a dropped piece's, since that's what the photo hangs off
// (ADR-011), so Yanchep National Park gets the reserve's, and it takes every piece's outline for
// the facilities (ADR-024).
export function mergeDoubles(places: Place[]): Place[] {
  const byName = new Map<string, Place[][]>()
  for (const place of places) {
    const groups = byName.get(place.name) ?? []
    const joined = groups.filter((group) =>
      group.some((other) => isSamePlace(other, place)),
    )
    byName.set(place.name, [
      ...groups.filter((group) => !joined.includes(group)),
      [...joined.flat(), place],
    ])
  }
  const keepers = new Map(
    [...byName.values()].flat().map((group): [Place, Place] => {
      if (group.length === 1) return [group[0], group[0]]
      const inIdOrder = places.filter((place) => group.includes(place))
      const parks = inIdOrder.filter((place) => place.kind === 'park')
      const named = inIdOrder.filter((place) => !place.unnamed)
      const candidates =
        parks.length > 0 ? parks : named.length > 0 ? named : inIdOrder
      const kept = candidates.reduce((kept, place) =>
        hectaresOf(place) > hectaresOf(kept) ? place : kept,
      )
      const listed = inIdOrder.find(
        (place) => place.hours || place.openingHours,
      )
      const wikidata =
        kept.wikidata || inIdOrder.find((place) => place.wikidata)?.wikidata
      // Every piece's outline, so a playground in a piece that's dropped still counts for the park.
      // The outlines only get used for that, and go before anything ships.
      const outline = inIdOrder.flatMap((place) => place.outline ?? [])
      return [
        kept,
        {
          ...kept,
          ...(listed?.hours && { hours: listed.hours }),
          ...(listed?.openingHours && { openingHours: listed.openingHours }),
          ...(wikidata && { wikidata }),
          ...(outline.length > 0 && { outline }),
        },
      ]
    }),
  )
  return places.flatMap((place) => keepers.get(place) ?? [])
}

// DBCA's imports name some reserves after their land records ("Unnamed WA51385"), private
// covenants or stretches of water, and none of those are somewhere to go. 5(1)(h) reserves are
// land the Conservation Commission holds for other uses, like a winery's farm.
const LAND_RECORD_NAMES = [
  /^Unnamed /,
  /5\(1\)\(h\) Reserve$/,
  /^Crown Reserve:/,
  /Conservation Covenant$/,
  /Management Area$/,
  /Marine (Park|Reserve)$/,
  // A marine park's zones, like Two Rocks National Park Zone out to sea off Mindarie
  /Zone$/,
  /Fish Habitat Protection Area$/,
]
const LAND_ACT_PURPOSE = / \d\(\d\)\([a-z]\) Reserve$/

// Someone's mapped the WA Museum's balconies as viewpoints, and a view from a floor of a building
// isn't an outing
const BUILDING_FLOOR = /\b(\d+(st|nd|rd|th)|ground) (level|floor)\b/i

// OpenStreetMap has no access tag on most school ovals or club tracks, but the name says it
const PRIVATE_GROUNDS = /\b(School|Grammar|Club)\b/

const isPrivateGrounds = (place: Place) =>
  place.kind === 'park' && PRIVATE_GROUNDS.test(place.name)

// An oval or a sports ground is mostly grass for club games, not somewhere to go of an evening,
// and some of them have Wikidata links that would keep them in whatever their size
const SPORTS_GROUNDS =
  /\b(Ovals?|Sports?|Sporting|Sportsfields?|Playing Fields?)\b/

const isSportsGround = (place: Place) =>
  place.kind === 'park' && SPORTS_GROUNDS.test(place.name)

const isBuildingFloor = (place: Place) =>
  place.kind === 'lookout' && BUILDING_FLOOR.test(place.name)

const isLandRecord = (place: Place) =>
  isReserve(place) && LAND_RECORD_NAMES.some((name) => name.test(place.name))

// "Matilda Bay Reserve 5(1)(g) Reserve" is Matilda Bay Reserve, and "Jorgensen Park," is a typo
const STRAY_END = /[\s,;:]+$/

const tidyName = (place: Place): Place => ({
  ...place,
  name: place.name.replace(LAND_ACT_PURPOSE, '').replace(STRAY_END, ''),
})

// The pin is the middle of the outline's bounding box, which can miss an L-shaped park
// altogether, so one that's outside every ring moves to the nearest corner of the biggest ring.
// The biggest, because a regional park's middle can sit closest to an offcut kilometres from the
// main bush. A relation whose rings wouldn't close has no outline to move onto.
function pinInside(place: Place): Place {
  if (!place.outline?.length) return place
  const pin: Point = [place.lat, place.lon]
  if (place.outline.some((ring) => isInsideRing(pin, ring))) return place
  const biggest = place.outline.reduce((kept, ring) =>
    parkHectares([ring]) > parkHectares([kept]) ? ring : kept,
  )
  const away = ([lat, lon]: Point) => distanceKm({ lat, lon }, place)
  const [lat, lon] = biggest.reduce((nearest, corner) =>
    away(corner) < away(nearest) ? corner : nearest,
  )
  return { ...place, lat, lon }
}

const needsSizeCheck = (place: Place) =>
  place.kind === 'park' || isReserve(place)

// ADR-003
const MIN_BEACH_HECTARES = 1
const NAMED_BEACH_KM = 1.5

// An unnamed beach next to a named one is mostly more of the same sand, and it would ship as a
// second Cottesloe Beach a few hundred metres from the real one. A small one is a strip of sand
// by a groyne.
const isSpareBeach = (place: Place, namedBeaches: Place[]) =>
  place.kind === 'beach' &&
  place.unnamed === true &&
  (hectaresOf(place) < MIN_BEACH_HECTARES ||
    namedBeaches.some((named) => distanceKm(named, place) <= NAMED_BEACH_KM))

// ADR-024
const BEACH_REACH_KM = 0.25

const smallest = (places: Place[], measure: (place: Place) => number) =>
  places.reduce<Place | undefined>(
    (best, place) => (!best || measure(place) < measure(best) ? place : best),
    undefined,
  )

// The park a facility's inside, and the smaller one when it's inside two, since a playground in
// Neil Hawkins Park isn't really Yellagonga Regional Park's
function parkFor(point: FacilityPoint, parks: Place[]): Place | undefined {
  const around = parks.filter((park) =>
    (park.outline ?? []).some((ring) =>
      isInsideRing([point.lat, point.lon], ring),
    ),
  )
  return smallest(around, hectaresOf)
}

// Most beaches are only a pin in the raw pull, so it's the closest beach whose pin is within 250 m,
// which is about the walk from the sand to the car park, and catches the toilets at Scarborough
// and Bathers Beach that sit just past 200 m
function beachFor(point: FacilityPoint, beaches: Place[]): Place | undefined {
  const near = beaches.filter(
    (beach) => distanceKm(point, beach) <= BEACH_REACH_KM,
  )
  return smallest(near, (beach) => distanceKm(point, beach))
}

// Accessible toilets are toilets as well, and a copy of the app from before ADR-033 only knows
// toilets, so the place gets both and the card shows one
const alsoCounts = (facility: Facility): Facility[] =>
  facility === 'accessible_toilets' ? [facility, 'toilets'] : [facility]

// A facility goes to one park at most, so a playground on the line between two parks doesn't show
// on both, and to one beach at most. A park and a beach can share one, since the toilets in Bell
// Park, about 60 m from Rockingham Beach's pin, are the beach's toilets too.
function withFacilities(places: Place[], points: FacilityPoint[]): Place[] {
  const parks = places.filter((place) => place.kind === 'park')
  const beaches = places.filter((place) => place.kind === 'beach')
  const found = new Map<Place, Set<Facility>>()
  for (const point of points) {
    for (const owner of [parkFor(point, parks), beachFor(point, beaches)]) {
      if (owner) {
        const has = found.get(owner) ?? new Set()
        for (const facility of alsoCounts(point.facility)) has.add(facility)
        found.set(owner, has)
      }
    }
  }
  return places.map((place) => {
    const has = found.get(place)
    return has
      ? { ...place, facilities: FACILITIES.filter((code) => has.has(code)) }
      : place
  })
}

// What the app gets from the raw pull. A route's pin is the middle of the whole thing, so a long
// trail that only starts in Perth (the Bibbulmun lands near Albany) is no use as a walk.
// The size filter and the pins need the outlines, so they run before they're dropped. Names get
// tidied before doubles get merged, and the merge comes after the size filter so a small double
// can't knock out a big one. The facilities get matched after the merge, so they only go to parks
// and beaches that ship, and before the outlines go, since a park needs its outline for that. The
// hours get worked out before this, by placesWithHours in opening-hours.ts, which keeps
// opening_hours.js out of anything the pull job runs.
export function shippedPlaces(
  places: Place[],
  facilities: FacilityPoint[] = [],
): Place[] {
  // The unnamed mark stays, so the maps links go by position for a made-up name
  return withFacilities(placesThatShip(places), facilities).map((place) => {
    const shipped = { ...place }
    delete shipped.outline
    delete shipped.openingHours
    delete shipped.fee
    return shipped
  })
}

// The places the trim keeps, before the facilities and with their outlines. The pull job's photo
// search runs on these, apart from the cafés and bars whose hours the trim can't read, since
// reading them needs opening_hours.js (ADR-029).
export function placesThatShip(places: Place[]): Place[] {
  const namedBeaches = places.filter(
    (place) => place.kind === 'beach' && !place.unnamed,
  )
  const kept = places
    .filter((place) => place.kind !== 'walk' || isInPerth(place))
    .filter((place) => !needsSizeCheck(place) || isGoodPark(place))
    .filter((place) => !isSpareBeach(place, namedBeaches))
    .filter(
      (place) =>
        !isLandRecord(place) &&
        !isBuildingFloor(place) &&
        !isPrivateGrounds(place) &&
        !isSportsGround(place),
    )
    .map(tidyName)
    .map(pinInside)
  return mergeDoubles(kept)
}

// The picker's list (ADR-016). OpenStreetMap had no two Perth points with one name on 6 Dec, so a
// second one just loses to the first, which is the older node, since Overpass gives them in id order.
export function shippedSuburbs(suburbs: Suburb[]): Suburb[] {
  const byName = new Map<string, Suburb>()
  for (const { name, lat, lon } of suburbs) {
    if (byName.has(name)) continue
    byName.set(name, { name, lat: round(lat), lon: round(lon) })
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

const jsonLines = (items: object[]) =>
  items.map((item) => JSON.stringify(item)).join(',\n')

// One place, suburb or facility per line, so each week's commit on the data branch shows what
// changed
export function toJsonLines(
  places: Place[],
  suburbs: Suburb[],
  facilities: FacilityPoint[],
  generated: string,
): string {
  return `{"generated":"${generated}","attribution":"© OpenStreetMap contributors, ODbL · All the Places, CC0","places":[\n${jsonLines(places)}\n],"suburbs":[\n${jsonLines(suburbs)}\n],"facilities":[\n${jsonLines(facilities)}\n]}\n`
}

// Chain brands keep words like "coffee" in the name.
export const normalisedName = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^the\b/, '')
    .replace(/[^\p{L}\p{N}]/gu, '')

const COMMON_WORDS = new Set([
  'the',
  'and',
  'cafe',
  'coffee',
  'bar',
  'pub',
  'hotel',
  'tavern',
  'inn',
  'bistro',
  'restaurant',
  'kitchen',
])

const distinctiveName = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{Nd}]+/u)
    .filter((word) => !COMMON_WORDS.has(word))
    .join('')

// Compare only nearby places of the same kind. A short name like the C in
// C Restaurant would otherwise match almost anything.
export function isSameName(first: string, second: string): boolean {
  const left = distinctiveName(first)
  const right = distinctiveName(second)
  return (
    left.length >= 4 &&
    right.length >= 4 &&
    (left.includes(right) || right.includes(left))
  )
}
