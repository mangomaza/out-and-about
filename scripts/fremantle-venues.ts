// The City of Fremantle tags each event with one of its own venues, like venue-library, but the
// page never says where that is. These are the venues its events used on 7 Dec 2026, each with its
// point from the OpenStreetMap element in the comment. An event anywhere else gets left out, and the
// run's log names the venue, so it's clear which one to add here (ADR-025).
export interface Venue {
  name: string
  lat: number
  lon: number
}

export const VENUES = new Map<string, Venue>([
  // relation/3126803
  ['bathers-beach', { name: 'Bathers Beach', lat: -32.05781, lon: 115.74123 }],
  // way/8031617
  [
    'esplanade-park',
    { name: 'Esplanade Park', lat: -32.05803, lon: 115.74497 },
  ],
  // relation/721631
  [
    'fremantle-arts-centre',
    { name: 'Walyalup Fremantle Arts Centre', lat: -32.0477, lon: 115.75399 },
  ],
  // way/30736908
  [
    'fremantle-leisure-centre',
    { name: 'Fremantle Leisure Centre', lat: -32.04832, lon: 115.75302 },
  ],
  // way/776923815
  [
    'fremantle-park-sports-and-community-centre',
    {
      name: 'Fremantle Park Sports and Community Centre',
      lat: -32.05105,
      lon: 115.75168,
    },
  ],
  // way/249711618, the Fremantle Police and Community Youth Centre in Hilton
  [
    'fremantle-pcyc',
    { name: 'Fremantle PCYC', lat: -32.06826, lon: 115.78191 },
  ],
  // way/44718557
  [
    'fremantle-town-hall',
    { name: 'Fremantle Town Hall', lat: -32.05427, lon: 115.74791 },
  ],
  // node/2409358109, inside the Walyalup Civic Centre. The council just calls it Library.
  ['library', { name: 'Fremantle Library', lat: -32.05409, lon: 115.74835 }],
  // way/166551582, 2 Thompson Road
  [
    'north-fremantle-community-hall',
    { name: 'North Fremantle Community Hall', lat: -32.03411, lon: 115.75393 },
  ],
  // way/1518112746
  [
    'samson-recreation-centre',
    { name: 'Samson Recreation Centre', lat: -32.07136, lon: 115.80161 },
  ],
  // way/50343032
  ['south-beach', { name: 'South Beach', lat: -32.07621, lon: 115.75096 }],
  // way/172796407, 2 Nannine Avenue
  ['sullivan-hall', { name: 'Sullivan Hall', lat: -32.05765, lon: 115.77061 }],
  // way/1002850150, 245 South Terrace
  [
    'the-meeting-place',
    { name: 'The Meeting Place', lat: -32.06854, lon: 115.75233 },
  ],
  // way/1071226373
  [
    'walyalup-civic-centre',
    { name: 'Walyalup Civic Centre', lat: -32.05423, lon: 115.74846 },
  ],
  // way/250488486, the square in front of the civic centre that used to be Kings Square
  [
    'walyalup-koort',
    { name: 'Walyalup Koort', lat: -32.05398, lon: 115.74834 },
  ],
])
