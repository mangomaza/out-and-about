import type { Venue } from './fremantle-venues.ts'

export type { Venue }

// Stirling's and Wanneroo's listings name each event's venue but never say where it is, and their
// pages only give a street address. These are the venues their outings used on 7 Dec 2026, by the
// name the listing gives them, each with its point from the OpenStreetMap element in the comment. A
// venue that isn't here can still be one of the app's own parks, beaches or reserves, and an event
// anywhere else gets left out, with the run's log naming the venue, so it's clear which one to add
// here (ADR-040). Joondalup's, Kwinana's and Rockingham's pages have a map with the venue's point,
// so they have no table.
export const STIRLING_VENUES = new Map<string, Venue>([
  // way/24973162
  [
    'Aintree Eglinton Reserve',
    { name: 'Aintree-Eglinton Reserve', lat: -31.85247, lon: 115.80718 },
  ],
  // way/25490295
  [
    'Charles Riley Memorial Reserve',
    { name: 'Charles Riley Memorial Reserve', lat: -31.86352, lon: 115.76104 },
  ],
  [
    'Main Hall, Charles Riley Reserve',
    { name: 'Charles Riley Memorial Reserve', lat: -31.86352, lon: 115.76104 },
  ],
  // way/50539618
  [
    'Grenville Reserve',
    { name: 'Grenville Reserve', lat: -31.90322, lon: 115.83587 },
  ],
  // way/1336552904
  [
    'Inglewood Bowling and Sports Club',
    {
      name: 'Inglewood Bowling and Sports Club',
      lat: -31.92004,
      lon: 115.87251,
    },
  ],
  // way/25490062
  [
    'North Beach Primary School Oval',
    { name: 'North Beach Primary School', lat: -31.85989, lon: 115.76083 },
  ],
  // A stand-in: way/141331765, the Scarborough Beach point, the same as Scarborough Foreshore.
  // OpenStreetMap doesn't have the amphitheatre, but it's on that foreshore, a couple of minutes'
  // walk from the point.
  [
    'Scarborough Amphitheatre',
    { name: 'Scarborough Amphitheatre', lat: -31.89697, lon: 115.75464 },
  ],
  // node/12682658942
  [
    'Scarborough Community Hub',
    { name: 'Scarborough Community Hub', lat: -31.89514, lon: 115.77472 },
  ],
  // way/141331765, Scarborough Beach
  [
    'Scarborough Foreshore',
    { name: 'Scarborough Beach', lat: -31.89697, lon: 115.75464 },
  ],
  // way/72449315
  [
    'Scarborough Primary School',
    { name: 'Scarborough Primary School', lat: -31.89697, lon: 115.76708 },
  ],
  // way/468718995, the Herb Graham Recreation Centre. The market's page gives Stirling Leisure
  // Mirrabooka's address as 38 Ashbury Crescent and says the market's behind Herb Graham. The
  // listing has an en dash in the name.
  [
    'Stirling Leisure \u2013 Mirrabooka',
    { name: 'Stirling Leisure Mirrabooka', lat: -31.86691, lon: 115.86131 },
  ],
  // way/145972277, Inglewood Library
  [
    'Stirling Libraries - Inglewood',
    { name: 'Inglewood Library', lat: -31.92093, lon: 115.88551 },
  ],
])

export const WANNEROO_VENUES = new Map<string, Venue>([
  // way/184604527
  [
    'Addison Park, Merriwa',
    { name: 'Addison Park, Merriwa', lat: -31.67051, lon: 115.71337 },
  ],
  // way/1587960491
  [
    'Alkimos Aquatic Recreation Centre',
    {
      name: 'Alkimos Aquatic Recreation Centre',
      lat: -31.6164,
      lon: 115.69424,
    },
  ],
  // way/184811895
  [
    'Belhaven Park, Quinns Rocks',
    { name: 'Belhaven Park, Quinns Rocks', lat: -31.65652, lon: 115.69447 },
  ],
  // node/276380169
  [
    'Clarkson Library',
    { name: 'Clarkson Library', lat: -31.68938, lon: 115.71733 },
  ],
  // way/1531554267, Dordaak Kepup - Library and Youth Innovation Hub, in Landsdale
  [
    'Dordaak Kepup Library',
    { name: 'Dordaak Kepup Library', lat: -31.80701, lon: 115.86334 },
  ],
  // way/686011892
  [
    'Girrawheen Library',
    { name: 'Girrawheen Library', lat: -31.83969, lon: 115.83872 },
  ],
  // way/25635435
  [
    'Hudson Park, Girrawheen',
    { name: 'Hudson Park, Girrawheen', lat: -31.83792, lon: 115.83518 },
  ],
  // way/37814996
  [
    'Kingsway Regional Sporting Complex',
    {
      name: 'Kingsway Regional Sporting Complex',
      lat: -31.81699,
      lon: 115.83202,
    },
  ],
  // way/824424180, Butler Central, which The Central is in
  [
    'The Central',
    { name: 'The Central, Butler', lat: -31.6365, lon: 115.6994 },
  ],
  // way/243606447, which the library's events give by its own name
  [
    'Wanneroo Library and Cultural Centre',
    {
      name: 'Wanneroo Library and Cultural Centre',
      lat: -31.75066,
      lon: 115.80558,
    },
  ],
  // way/243606447, the Wanneroo Library and Cultural Centre, which has the gallery and museum in it
  [
    'Wanneroo Regional Gallery',
    { name: 'Wanneroo Regional Gallery', lat: -31.75066, lon: 115.80558 },
  ],
  [
    'Wanneroo Regional Museum',
    { name: 'Wanneroo Regional Museum', lat: -31.75066, lon: 115.80558 },
  ],
  // way/45774409
  [
    'Wanneroo Showgrounds',
    { name: 'Wanneroo Showgrounds', lat: -31.75736, lon: 115.80396 },
  ],
])

// Each council's suburbs, so a venue the table doesn't have only matches one of the app's parks
// whose nearest suburb is one of them. A box around Wanneroo would take in the whole City of
// Joondalup, and one around Stirling bits of Cambridge, Vincent and Bayswater. Churchlands, Mount
// Lawley and Wembley Downs are only partly Stirling's.
export const STIRLING_SUBURBS = new Set([
  'Balcatta',
  'Balga',
  'Carine',
  'Churchlands',
  'Coolbinia',
  'Dianella',
  'Doubleview',
  'Glendalough',
  'Gwelup',
  'Hamersley',
  'Herdsman',
  'Inglewood',
  'Innaloo',
  'Joondanna',
  'Karrinyup',
  'Menora',
  'Mirrabooka',
  'Mount Lawley',
  'Nollamara',
  'North Beach',
  'Osborne Park',
  'Scarborough',
  'Stirling',
  'Trigg',
  'Tuart Hill',
  'Watermans Bay',
  'Wembley Downs',
  'Westminster',
  'Woodlands',
  'Yokine',
])

export const WANNEROO_SUBURBS = new Set([
  'Alexander Heights',
  'Alkimos',
  'Ashby',
  'Banksia Grove',
  'Butler',
  'Carabooda',
  'Carramar',
  'Clarkson',
  'Darch',
  'Eglinton',
  'Girrawheen',
  'Gnangara',
  'Hocking',
  'Jandabup',
  'Jindalee',
  'Koondoola',
  'Landsdale',
  'Madeley',
  'Marangaroo',
  'Mariginiup',
  'Merriwa',
  'Mindarie',
  'Neerabup',
  'Nowergup',
  'Pearsall',
  'Pinjar',
  'Quinns Rocks',
  'Ridgewood',
  'Sinagra',
  'Tamala Park',
  'Tapping',
  'Two Rocks',
  'Wangara',
  'Wanneroo',
  'Yanchep',
])

export const JOONDALUP_SUBURBS = new Set([
  'Beldon',
  'Burns Beach',
  'Connolly',
  'Craigie',
  'Currambine',
  'Duncraig',
  'Edgewater',
  'Greenwood',
  'Heathridge',
  'Hillarys',
  'Iluka',
  'Joondalup',
  'Kallaroo',
  'Kingsley',
  'Kinross',
  'Marmion',
  'Mullaloo',
  'Ocean Reef',
  'Padbury',
  'Sorrento',
  'Warwick',
  'Woodvale',
])

// Canning's and Subiaco's venues the same way, as their outings had them on 7 Dec 2026 (ADR-042).
// Subiaco's own venues have points, but Market Square Park's and Lake Jualbup's are rounded to two
// decimals, half a kilometre out, so they're here too.
export const CANNING_VENUES = new Map<string, Venue>([
  // A stand-in: way/807448393, the Civic Gardens site next to the council's offices, whose
  // address the page gives as 2 Civic Gardens. OpenStreetMap doesn't have the amphitheatre.
  [
    'Civic Amphitheatre',
    { name: 'Civic Amphitheatre, Cannington', lat: -32.01802, lon: 115.92807 },
  ],
  // way/22496836
  [
    'Edgeware Park',
    { name: 'Edgeware Park, Lynwood', lat: -32.03363, lon: 115.92921 },
  ],
  // way/239925459
  [
    'Shelley Beach Foreshore Park',
    { name: 'Shelley Foreshore Reserve', lat: -32.02718, lon: 115.88345 },
  ],
])

// Canning's two weekly markets are at Perth Markets, 280 Bannister Road, Canning Vale, which their
// pages only say in the text, so they're placed by name. node/12836684502 is the Sunday market, and
// way/243117915 is Market City, where the wholesalers open up on a Saturday.
export const CANNING_VENUES_BY_EVENT = new Map<string, Venue>([
  [
    'Saturday Wholesale Market',
    { name: 'Perth Markets, Canning Vale', lat: -32.07198, lon: 115.89447 },
  ],
  [
    'Sunday Community Markets',
    { name: 'Canning Vale Sunday Markets', lat: -32.07183, lon: 115.89696 },
  ],
])

export const SUBIACO_VENUES = new Map<string, Venue>([
  // way/5445226, Lake Jualbup Reserve
  ['Lake Jualbup', { name: 'Lake Jualbup', lat: -31.95858, lon: 115.81214 }],
  // way/153158820, Market Square
  [
    'Market Square Park',
    { name: 'Market Square Park, Subiaco', lat: -31.94436, lon: 115.82682 },
  ],
])

// Bentley, Canning Vale, Leeming, St James and Welshpool are only partly Canning's, and Jolimont
// only partly Subiaco's
export const CANNING_SUBURBS = new Set([
  'Bentley',
  'Canning Vale',
  'Cannington',
  'East Cannington',
  'Ferndale',
  'Leeming',
  'Lynwood',
  'Parkwood',
  'Queens Park',
  'Riverton',
  'Rossmoyne',
  'Shelley',
  'St James',
  'Welshpool',
  'Willetton',
  'Wilson',
])

export const SUBIACO_SUBURBS = new Set([
  'Daglish',
  'Jolimont',
  'Shenton Park',
  'Subiaco',
])

// Armadale's feed names each venue and links its street address, but has no points. Its big nights,
// the carols and Australia Day, only give the suburb, Armadale, and they're both at Memorial Park
// on Jull Street. The libraries are here because a film or a show there counts as an outing
// (ADR-043).
export const ARMADALE_VENUES = new Map<string, Venue>([
  // way/175963190
  [
    'Armadale',
    { name: 'Memorial Park, Armadale', lat: -32.15111, lon: 116.01539 },
  ],
  [
    'Memorial Park',
    { name: 'Memorial Park, Armadale', lat: -32.15111, lon: 116.01539 },
  ],
  // way/1475184136
  [
    'Armadale Library',
    { name: 'Armadale Library', lat: -32.15126, lon: 116.01424 },
  ],
  // node/10600654912
  [
    'Kelmscott Library',
    { name: 'Kelmscott Library', lat: -32.11309, lon: 116.01518 },
  ],
  // node/12454427111
  [
    'Piara Waters Library',
    { name: 'Piara Waters Library', lat: -32.12484, lon: 115.92309 },
  ],
  // way/1149348002
  [
    'Seville Grove Library',
    { name: 'Seville Grove Library', lat: -32.13184, lon: 116.00184 },
  ],
  [
    'Seville Grove Public Library',
    { name: 'Seville Grove Library', lat: -32.13184, lon: 116.00184 },
  ],
])

export const ARMADALE_SUBURBS = new Set([
  'Armadale',
  'Ashendon',
  'Bedfordale',
  'Brookdale',
  'Camillo',
  'Champion Lakes',
  'Forrestdale',
  'Harrisdale',
  'Haynes',
  'Hilbert',
  'Illawarra',
  'Karragullen',
  'Kelmscott',
  'Lesley',
  'Mount Nasura',
  'Mount Richon',
  'Piara Waters',
  'Roleystone',
  'Seville Grove',
  'Westfield',
  'Wungong',
])

export const KWINANA_SUBURBS = new Set([
  'Anketell',
  'Bertram',
  'Calista',
  'Casuarina',
  'Hope Valley',
  'Kwinana Beach',
  'Kwinana Town Centre',
  'Leda',
  'Mandogalup',
  'Medina',
  'Naval Base',
  'Orelia',
  'Parmelia',
  'Postans',
  'The Spectacles',
  'Wandi',
  'Wellard',
])

// Rockingham's pages have a map like Joondalup's, so it only needs its suburbs, for a page without
// one
export const ROCKINGHAM_SUBURBS = new Set([
  'Baldivis',
  'Cooloongup',
  'East Rockingham',
  'Garden Island',
  'Golden Bay',
  'Hillman',
  'Karnup',
  'Keralup',
  'Peron',
  'Port Kennedy',
  'Rockingham',
  'Safety Bay',
  'Secret Harbour',
  'Shoalwater',
  'Singleton',
  'Waikiki',
  'Warnbro',
])

// Belmont's listing names the venue but doesn't say where it is, and puts the room first, like
// "Events Room, Ruth Faulkner Library", so these go by any part of it between commas. Miles Park is
// one of the app's parks.
export const BELMONT_VENUES = new Map<string, Venue>([
  // way/1205901373
  [
    'Ruth Faulkner Library',
    { name: 'Ruth Faulkner Library', lat: -31.96302, lon: 115.93407 },
  ],
  // node/311310219
  [
    'Reading Cinemas',
    { name: 'Reading Cinemas Belmont', lat: -31.96748, lon: 115.93335 },
  ],
])

export const BELMONT_SUBURBS = new Set([
  'Ascot',
  'Belmont',
  'Cloverdale',
  'Kewdale',
  'Perth Airport',
  'Redcliffe',
  'Rivervale',
])

// Bayswater's pages name the venue with its address after it, like "Bert Wright Park, Bayswater",
// so these go by the part before the comma
export const BAYSWATER_VENUES = new Map<string, Venue>([
  // node/1542960864, Bayswater Library at 25 King William St, since OpenStreetMap doesn't have the
  // community centre next door at 27
  [
    'Bayswater Community Centre',
    { name: 'Bayswater Community Centre', lat: -31.92002, lon: 115.91371 },
  ],
  // way/37405572
  [
    'Bert Wright Park',
    { name: 'Bert Wright Park', lat: -31.91982, lon: 115.91387 },
  ],
  // way/268639081
  [
    "Hawaiian's Noranda Shopping Centre",
    { name: "Hawaiian's Noranda", lat: -31.87688, lon: 115.89535 },
  ],
  // way/299863101, Peninsula Farm, which its page only gives the address of
  ['2C Johnson Rd', { name: 'Peninsula Farm', lat: -31.94277, lon: 115.91033 }],
])

// The suburbs the City's own events filter lists
export const BAYSWATER_SUBURBS = new Set([
  'Bayswater',
  'Bedford',
  'Dianella',
  'Embleton',
  'Maylands',
  'Morley',
  'Mount Lawley',
  'Noranda',
])

// Vincent's event pages give each venue as it'd be written on an envelope, sometimes with the
// event's own name in front, like the farmers market's, and no point. The library's here because a
// film or a show there counts as an outing, and the carols are on Hyde Park's stage (ADR-044).
export const VINCENT_VENUES = new Map<string, Venue>([
  // way/37379587
  [
    'Kyilla Community Farmers Market, Kyilla Park, Clieveden St, North Perth',
    { name: 'Kyilla Park', lat: -31.91998, lon: 115.85298 },
  ],
  // way/4938194
  [
    'Hyde Park, Stage Area, William Street, Highgate',
    { name: 'Hyde Park', lat: -31.93831, lon: 115.8628 },
  ],
  // node/12161163029
  [
    'North Perth Town Hall, 26 View St, North Perth WA 6006',
    { name: 'North Perth Town Hall', lat: -31.93144, lon: 115.85666 },
  ],
  // way/153026536
  [
    '99 Loftus Street, Leederville WA 6007',
    { name: 'Vincent Library', lat: -31.93458, lon: 115.8453 },
  ],
])

// The app's places file a few of Vincent's parks under the suburb next door, like Robertson Park
// under Northbridge, so those count too
export const VINCENT_SUBURBS = new Set([
  'Coolbinia',
  'Highgate',
  'Leederville',
  'Mount Hawthorn',
  'Mount Lawley',
  'North Perth',
  'Northbridge',
  'Perth',
  'West Perth',
])

// Leisurelife Centre, way/442376004
const leisurelifeCentre = {
  name: 'Leisurelife Centre',
  lat: -31.98407,
  lon: 115.89948,
}

export const SOUTH_PERTH_VENUES = new Map<string, Venue>([
  // node/13479224158
  [
    'Sir James Mitchell Park - Flagpole',
    {
      name: 'Sir James Mitchell Park - Flagpole',
      lat: -31.97448,
      lon: 115.86135,
    },
  ],
  // The corner of Mill Point Road and Coode Street
  [
    'Sir James Mitchell Park, Cnr of Mill Point Road and Coode Street, South Perth',
    { name: 'Sir James Mitchell Park', lat: -31.97726, lon: 115.8648 },
  ],
  // node/7736977349
  [
    'South Perth Library',
    { name: 'South Perth Library', lat: -31.98798, lon: 115.86666 },
  ],
  // node/6448925696
  [
    'Manning Library',
    { name: 'Manning Library', lat: -32.01545, lon: 115.86747 },
  ],
  ['Victoria Park Leisurelife Centre', leisurelifeCentre],
])

export const SOUTH_PERTH_SUBURBS = new Set([
  'Como',
  'Karawara',
  'Kensington',
  'Manning',
  'Salter Point',
  'South Perth',
  'Waterford',
])

// Victoria Park's list gives each event's venue, so the ones it doesn't know never get their page
// fetched. The library is just its street address. The community cinema is the outdoor one in
// Charles Paterson Park, by the Causeway (ADR-044).
export const VICTORIA_PARK_VENUES = new Map<string, Venue>([
  // node/59867783
  [
    '27 Sussex Street, East Victoria Park',
    { name: 'Victoria Park Library', lat: -31.98432, lon: 115.90009 },
  ],
  // way/36993401
  ['Burswood Park', { name: 'Burswood Park', lat: -31.96215, lon: 115.8982 }],
  // way/36958134
  [
    'Burswood Community Cinema',
    { name: 'Burswood Community Cinema', lat: -31.96591, lon: 115.88949 },
  ],
  // way/256677306
  [
    'John MacMillan Park, Kent St, East Victoria Park WA 6101',
    { name: 'John Macmillan Park', lat: -31.98346, lon: 115.89987 },
  ],
  ['Leisurelife Centre, East Victoria Park', leisurelifeCentre],
  // way/695799456
  ['Optus Stadium', { name: 'Optus Stadium', lat: -31.95104, lon: 115.88908 }],
])

export const VICTORIA_PARK_SUBURBS = new Set([
  'Bentley',
  'Burswood',
  'Carlisle',
  'East Victoria Park',
  'Kensington',
  'Lathlain',
  'St James',
  'Victoria Park',
  'Welshpool',
])

// Gosnells' event pages have a map with the venue's point, all but the ones at more than one place,
// like Jingle All the Way at the Civic Centre and Centennial Pioneer Park. These go by the part of
// each place before its first comma, and Harmony Fields is one of the app's parks.
export const GOSNELLS_VENUES = new Map<string, Venue>([
  // way/552484889, which OpenStreetMap calls Pioneer Park
  [
    'Centennial Pioneer Park',
    { name: 'Centennial Pioneer Park', lat: -32.06915, lon: 116.00184 },
  ],
])

// The suburbs its event calendar has a filter for
export const GOSNELLS_SUBURBS = new Set([
  'Beckenham',
  'Canning Vale',
  'Gosnells',
  'Huntingdale',
  'Kenwick',
  'Langford',
  'Maddington',
  'Martin',
  'Orange Grove',
  'Southern River',
  'Thornlie',
])
