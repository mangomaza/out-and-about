// Photos that pass the rules in photos.ts but don't show the place, by their Commons file name.
// A place whose OpenStreetMap tag points at the wrong Wikidata item goes in by its id instead, so
// the place the photo really is of keeps it. The deploy checks this, so a new entry comes off the
// site on the next deploy (ADR-011). From going through every photo by eye, on the pulls of 6 Dec
// and of 6 Dec after the open-now kinds came in.
export const SKIPPED_PHOTOS = new Set([
  // The clubrooms, not the reserve
  'Hourglass Reserve, Cooloongup, November 2020 05.jpg',
  // A close-up of a weather vane on the rocks, for all of Woodman Point
  'Weather vane at Woodman Point, June 2022 03.jpg',
  // One of the Fremantle Writers Walk plaques, on a post in a street
  'Kim Scott monument.jpg',
  // A satellite render of the whole island
  'Rottnest Island.jpg',
  // The welcome sign and a chain-link fence
  'Careeba Reserve, Rockingham, December 2026 14.jpg',
  // A gate pillar and its name plaque
  'Entrance to Supreme Court Gardens in Perth.jpg',
  // A painted aerial view of the Cottesloe Civic Centre in 1950
  'Cottesloe Civic Centre 1950.JPG',
  // The old factory front and the street
  'Mills and Wares Park 2018-10-10 1454.jpg',
  // The park's name sign
  'AUS Perth, Fremantle, Valley Park 004.jpg',
  // A sign on a fence
  'WTF Tom Wilson Fremantle Park sign.jpg',
  // A memorial plaque
  'Pioneer memorial in Masons Landing Park, June 2021.jpg',
  // Beatty Park Leisure Centre and its car park
  'Beatty park gnangarra 01.JPG',
  // The entry sign
  'Walyunga National Park entry station, September 2024 06.jpg',
  // A sign by the road
  'Beelu National Park sign 2008.jpg',
  // The council's name sign
  'Wellington Square.JPG',
  // Mostly the road, with the park behind it
  'Woolshed Park, Palmyra.jpg',
  // The name post, close up
  'Harold Boas Gardens.jpg',
  // The WA Maritime Museum in Fremantle, tagged with the whole WA Museum's Wikidata item, so it
  // got Boola Bardip's photo
  'way/47121746',
])
