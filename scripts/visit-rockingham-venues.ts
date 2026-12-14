import type { Venue } from './council-venues.ts'

// Teamup's LOCATION names on 14 Dec 2026. The numbers are OpenStreetMap
// elements from Overpass. Where only the street is mapped, the pin is on
// that way outside the lot checked in Landgate's Cadastre Address (ADR-064).
const theatre = {
  name: 'Rockingham Theatre Company',
  lat: -32.27691,
  lon: 115.73693,
}
const garyHolland = {
  name: 'Gary Holland Community Centre',
  lat: -32.27604,
  lon: 115.73208,
}
const peelEstate = { name: 'Peel Estate Wines', lat: -32.41061, lon: 115.784 }
const churchill = { name: 'Churchill Park', lat: -32.27491, lon: 115.73017 }

export const VISIT_ROCKINGHAM_VENUES = new Map<string, Venue>([
  // way/46929633, no. 42
  [
    '42 Bakewell Drive',
    { name: '42 Bakewell Drive, Port Kennedy', lat: -32.36996, lon: 115.76312 },
  ],
  // way/176361463
  [
    'Rockingham Centre',
    { name: 'Rockingham Centre', lat: -32.28965, lon: 115.74516 },
  ],
  // way/253553711, the clubhouse
  [
    'Secret Harbour Golf Links',
    { name: 'Secret Harbour Golf Links', lat: -32.40803, lon: 115.74912 },
  ],
  // way/669489685
  [
    '99 Dixon Road',
    { name: 'Rockingham Fire Station', lat: -32.27661, lon: 115.7683 },
  ],
  // way/24986004, Bell Park in the app
  ['Bell Park Reserve', { name: 'Bell Park', lat: -32.27333, lon: 115.73272 }],
  // way/700513281, the shops at 9 Kent Street
  [
    'Shop 10/9 Kent Street',
    {
      name: 'Shop 10/9 Kent Street, Rockingham',
      lat: -32.27697,
      lon: 115.73077,
    },
  ],
  // node/13461609874, WA Surf on the beach side of the roundabout
  [
    'Corner of Safety Bay Road and Arcadia Drive',
    {
      name: 'Safety Bay Road and Arcadia Drive, Safety Bay',
      lat: -32.30463,
      lon: 115.71157,
    },
  ],
  // node/7560702987, the clubhouse at 2 Val Street
  [
    'The Cruising Yacht Club of WA',
    { name: 'The Cruising Yacht Club of WA', lat: -32.2761, lon: 115.72763 },
  ],
  // node/7560056049
  [
    'Rockingham Arts Centre',
    { name: 'Rockingham Arts Centre', lat: -32.27652, lon: 115.73102 },
  ],
  // way/1121185107, the Rotary market car park behind Dôme and the Gary Holland Centre
  [
    'Kent Street Car Park',
    { name: 'Kent Street Car Park', lat: -32.27629, lon: 115.7316 },
  ],
  // way/700513322
  ['Rockingham Foreshore (Churchill Park)', churchill],
  ['Churchill Park', churchill],
  ['Rockingham Foreshore', { ...churchill, name: 'Rockingham Foreshore' }],
  // way/1121185109
  ['Village Green', { name: 'Village Green', lat: -32.2768, lon: 115.73326 }],
  // way/19830407, no. 290
  ['Peel Estate Wines 290 Fletcher Road', peelEstate],
  ['Peel Estate Wines', peelEstate],
  // way/1062812293, the track beside Secret Harbour Primary School on Maratea Parade
  [
    'Secret Harbour Oval',
    { name: 'Secret Harbour Oval', lat: -32.40566, lon: 115.75865 },
  ],
  // node/7105920851, 4 Kent Street
  [
    'Encore Rockingham',
    { name: 'Encore Rockingham, VAT 116', lat: -32.27657, lon: 115.72989 },
  ],
  // way/25471814, no. 18
  [
    'Ritz Party Showroom',
    { name: 'Ritz Party Showroom', lat: -32.27625, lon: 115.74746 },
  ],
  // way/700513253
  ["RTC 'The Castle'", theatre],
  ['Rockingham Theatre Company', theatre],
  // way/600733551
  ['Gary Holland Centre', garyHolland],
  ['Gary Holland Community Centre', garyHolland],
  // way/176487311
  [
    'Palm Beach Jetty',
    { name: 'Palm Beach Jetty', lat: -32.27624, lon: 115.72055 },
  ],
  // way/176361472
  ['Syren Street', { name: 'Syren Street', lat: -32.28831, lon: 115.74764 }],
  // way/1174199608
  [
    'Baldivis Indoor Sports Complex',
    { name: 'Baldivis Indoor Sports Complex', lat: -32.3473, lon: 115.79636 },
  ],
  // node/10821245155
  [
    'Safety Bay Yacht Club',
    { name: 'Safety Bay Yacht Club', lat: -32.30491, lon: 115.71182 },
  ],
  // way/600711893, Ace Cinemas on Syren Street
  [
    'ACE HOYTS Rockingham',
    { name: 'ACE HOYTS Rockingham', lat: -32.28822, lon: 115.74769 },
  ],
  // way/1419049142, the centre
  [
    'Rockingham Central',
    { name: 'Rockingham Central', lat: -32.29225, lon: 115.74258 },
  ],
  // way/468930486, the City's community event on Robbos Way
  [
    'Robbos Way',
    { name: 'Robbos Way, Kwinana Town Centre', lat: -32.243, lon: 115.81355 },
  ],
  // way/808549115
  [
    'Rockingham Library',
    { name: 'Rockingham Central Library', lat: -32.27798, lon: 115.75188 },
  ],
])
