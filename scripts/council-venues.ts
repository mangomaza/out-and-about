import type { Venue } from './fremantle-venues.ts'

export type { Venue }

// The councils' listings name each event's venue but never say where it is, and their pages only
// give a street address. These are the venues their outings used on 7 Dec 2026, by the name the
// listing gives them, each with its point from the OpenStreetMap element in the comment. An event
// anywhere else gets left out, and the run's log names the venue, so it's clear which one to add
// here (ADR-039).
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
])

export const WANNEROO_VENUES = new Map<string, Venue>([
  // way/184604527
  [
    'Addison Park, Merriwa',
    { name: 'Addison Park, Merriwa', lat: -31.67051, lon: 115.71337 },
  ],
  // way/184811895
  [
    'Belhaven Park, Quinns Rocks',
    { name: 'Belhaven Park, Quinns Rocks', lat: -31.65652, lon: 115.69447 },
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
