// Photos that pass the rules in photos.ts but don't show the place, by their Commons file name.
// A place whose OpenStreetMap tag points at the wrong Wikidata item goes in by its id instead, so
// the place the photo really is of keeps it. The deploy checks this, so a new entry comes off the
// site on the next deploy (ADR-011). From going through every photo by eye, on the pulls of 6 Dec
// and of 6 Dec after the open-now kinds came in, and the search's finds on 7 Dec (ADR-029).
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
  // Shops in Rivervale, not the bar, found for Empire Bar
  'OIC rivervale shops GE nr cornwall.jpg',
  // A warning sign on the A Shed's gate, found for Gage Roads Brewery
  "'A' Shed renovations for Gage Roads brewery.jpg",
  // A musician on stage, not the pub, found for Rosemount Hotel
  'Adem K Live at the Rosemount Hotel.jpg',
  // A shop in the Belmont Forum, found for The Belmont
  'Schnitz, Belmont Forum.jpg',
  // Open water on the Canning River, nothing of the beach, found for Shelley Beach
  'Canning River, Western Australia, City.jpg',
  // A street sign on Beach Road, found for Waterman Beach
  'Beach Road 000 E Waterman beginning.jpg',
  // Scaffolding on the Subiaco Library, found for Subiaco Museum
  'Subiaco Library renovations 03.jpg',
  // A fossil in the WA Museum, not the Maritime Museum, found for Western Australian Maritime Museum
  'Marsupial lion WA.jpg',
  // A council lawnmower on the oval, found for Aintree-Eglinton Reserve
  'City of Stirling lawnmower at Aintree Eglinton.jpg',
  // Dolphins at the marine park that closed in 1990, found for Atlantas Marine Park
  'Water training.jpg',
  // The park sign, found for Bicton Quarantine Park
  'Bicton Quarantine Park sign - panoramio.jpg',
  // A road through the park, found for Bull Creek Park
  '2025-04-05 Geogeeks Rossmoyne 21.jpg',
  // The toilet block and car park, found for Careeba Reserve
  'Careeba Reserve, Rockingham, December 2026 06.jpg',
  // Building works, found for Charnwood Park
  'Charnwood Park.jpg',
  // The Civic Centre in 1950, found for Civic Gardens
  'Cottesloe Civic Centre entrance 1950.JPG',
  // A memorial stone, found for Claremont Park
  'Freshwater Bay Convict Depot memorial 01.jpg',
  // A politician at a press conference, found for Clifton Park
  'Mihael McCoy gnangarra 010820.jpg',
  // A street at night with smoke, found for Esplanade Park
  'Collie Street with artificial smoke.jpg',
  // A plaque, found for Fremantle War Memorial
  'Freopedia survey 2014-06-01 United States Submarine Veterans of World War II.JPG',
  // A ride-on mower, found for George Burnett Reserve
  'Kubota ZD331 at George Burnett.jpg',
  // The park sign, found for Gibson Park
  '2013-08-11 1034 Freopedia plaque at Gibson Park.JPG',
  // Inside the bowling club hall, found for Hilton Park
  'Hall of Hilton Bowling Club.jpg',
  // The history sign, found for Mills and Wares Park
  'Mills and Wares Park 2018-10-10 1451.jpg',
  // A circus tent, found for Princess May Park
  'CircusWA tent.jpg',
  // Floodlights at night, found for Redcliffe Park
  'Redcliffe Park.jpg',
  // A weather station cage, found for Rosalie Park
  'Rosalie Park weather station, in front of QEII Medical Centre - panoramio.jpg',
  // Cars and a stairwell, found for W. H. Kitson Park
  'W H Kitson Park, East Fremantle 02.jpg',
  // The park sign, found for Whiteman Park
  'OIC whiteman park sign.jpg',
  // Bare dirt and power lines, found for Willeri Park
  'Parkwood Willeri Park from Vellgrove 2.jpg',
  // A plaque, found for America's Cup Walk
  "America's Cup Walk, Australia III and IV.jpg",
  // A close-up of a fairy-wren, found for Bibra Lake Reserve
  'Splendid Fairy-wren (Malarus splendens) of Bibra Lake Reserve, Western Australia.jpg',
  // A footpath beside a road, found for Challenger Cray Trail
  'Challenger Cray Trail 20.jpg',
  // A plaque in the pavement, found for Fremantle Writers Walk
  'Fremantle Writers Walk 02.jpg',
  // A close-up of a leaf, found for Talbot Road Nature Reserve
  'Bossiaea (7159768957).jpg',
  // Rosemount Bowl, not the hotel, found for Rosemount Hotel
  'Rosemount Theatre gn.jpg',
  // Scaffolding on the Subiaco Library, found for Subiaco Museum
  'Subiaco Library renovations 01.jpg',
  // An old photo of a seal show, found for Atlantas Marine Park
  'Seal of approval.jpg',
  // A road through the park, found for Bull Creek Park
  'Bull Creek Park.jpg',
  // The toilet block and car park, found for Careeba Reserve
  'Careeba Reserve, Rockingham, December 2026 07.jpg',
  // A memorial stone, found for Claremont Park
  'Freshwater Bay Convict Depot memorial 03.jpg',
  // A circus tent, found for Princess May Park
  'WA Circus School.jpg',
  // A fire danger sign, found for Whiteman Park
  'Whiteman P. Fire warning sign.jpg',
  // A signpost and a building, found for America's Cup Walk
  "America's Cup Walk, Australias location.jpg",
  // A street corner, found for Challenger Cray Trail
  'Challenger Cray Trail 06.jpg',
  // A plaque on a post, found for Fremantle Writers Walk
  'Fremantle Writers Walk 03.jpg',
  // A close-up of a flower, found for Talbot Road Nature Reserve
  'Bossiaea (7344972866).jpg',
  // A dog statue somewhere on the harbour, not clearly this one, found for Southern Crossing
  'AUS Perth, Fremantle, Harbour 004.jpg',
  // A sign for the Subiaco Library renovations, found for Subiaco Museum
  'Subiaco Library renovations 02.jpg',
  // An old poster of the water ski show, found for Atlantas Marine Park
  'Atlantis Triple Roman Ride.jpg',
  // The toilet block and car park, found for Careeba Reserve
  'Careeba Reserve, Rockingham, December 2026 05.jpg',
  // A plaque, found for Claremont Park
  'Freshwater Bay Convict Depot memorial 02.jpg',
  // A tram and a car park through a window, found for Whiteman Park
  'White man Pk tram gn.jpg',
  // A plaque, found for America's Cup Walk
  "America's Cup Walk, America II.jpg",
  // A footpath and a wheelie bin, found for Challenger Cray Trail
  'Challenger Cray Trail 05.jpg',
  // A close-up of a flower, found for Talbot Road Nature Reserve
  'Bossiaea (7344971240).jpg',
  // A church, not the museum, found for Subiaco Museum
  'Subiaco Church.jpg',
  // A person in front of a poster, found for Atlantas Marine Park
  'Atlantis Rising.jpg',
  // A street corner, found for Challenger Cray Trail
  'Challenger Cray Trail 04.jpg',
  // A close-up of a flower, found for Talbot Road Nature Reserve
  'Bossiaea (7159767887).jpg',
  // A car park, found for Challenger Cray Trail
  'Challenger Cray Trail 19.jpg',
  // One sculpture at Rockingham station, found for both the Techno Penguin and the Techno Seal
  'Public art at Rockingham railway station, November 2020 02.jpg',
  // Rupert Street, found for the Subiaco Museum
  'Subiaco - Rupert Street from N.jpg',
  // The marine park back when it was open, dolphins and all, not the ruins there now
  'Atlantis Marine Park.jpg',
  // Brampton Park's lake, found for Kingsbridge Park
  'BramptonParkButler.jpg',
  // Another of the one sculpture at Rockingham station, found for both the Techno Penguin and Seal
  'Public art at Rockingham railway station, November 2020 03.jpg',
  // A path with a pop-up library sign, found for the Subiaco Museum
  'Subiaco Library renovations 04.jpg',
  // An old promo shot from when Atlantis was open, not the park there now
  'Atlantis Children of the sun.jpg',
])
