// Photos the weekly search found that have been checked by eye and show the place (ADR-029). Each
// one is the place it was checked for, a space, and its Commons file name, so a photo that's right
// for one place never ships on another without a look. The deploy only ships a found photo that's
// on here, and the skip list still wins. npm run photo-sheet makes a contact sheet of the ones
// waiting and prints their lines. The first 94 are the photos marked as showing the place in the
// by-eye check of the search's picks on 7 Dec, before it ever ran in the weekly pull.
export const CHECKED_PHOTOS = new Set([
  // Alexander Heights Park, park in Alexander Heights
  'way/50126988 OIC alex hts AH park 2.jpg',
  // Altone Park, park in Beechboro
  'way/37819641 Altone Park AFL and clubrooms.jpg',
  'way/37819641 Altone Park BMX track.jpg',
  // Aviation Heritage Museum, museum in Brentwood
  'way/1285020779 Roof interior at the Aviation Heritage Museum, Bull Creek.jpg',
  // Bardon Park, park in Maylands
  'way/36984900 Bardon Park, Maylands, Western Australia, September 2021 03.jpg',
  // Beach Point Cafe, café in Coogee
  'node/9572709420 Cafe sign in Coogee.jpg',
  // Beasley Park, park in Leeming
  'way/22772555 Beasley Park gn.jpg',
  // Beeliar Regional Park - Lake Coogee, walk in Lake Coogee
  'way/1007488689 Market Garden Swamp, Beeliar Regional Park, June 2021 05.jpg',
  // Beelu National Park, walk in Paulls Valley
  'relation/12926727 Mundaring Weir - April 2025.jpg',
  'relation/12926727 Mundaring Weir National Park SMC.jpg',
  // Buckland Hill WW2 Tunnels Command Post and Tour Startpoint, museum in Mosman Park
  'way/1443388364 Leighton Battery July 2025.jpg',
  // Central Park, park in Joondalup
  'way/57802421 Joondalup Central Park (2).jpg',
  // City Beach, beach in City Beach
  'way/141331767 Beach sunset Perth.jpg',
  // Clancy's Fish Pub, bar in Fremantle
  "way/47125162 Clancy's pub, Fremantle.jpg",
  // Coogee Rotary Lookout, lookout in Coogee
  'node/3977605783 Coogee Rotary lookout 03.jpg',
  // Court Hotel, bar in Northbridge
  'way/147950122 The Court, April 2019.jpg',
  // Cultural Council Lookout, lookout in North Coogee
  'node/793932619 South Fremantle seen from Manning Park lookout, November 2019.jpg',
  // Dryandra Lookout, lookout in Crawley
  'node/1640414050 Seat near the water - panoramio.jpg',
  // Foot of the Falls, lookout in Lesmurdie
  'node/4967773529 Lesmurdie Falls, Lesmurdie Falls National Park, Western Australia.jpg',
  // Fred Jones Reserve, park in Palmyra
  'way/285421993 Fred Jones Reserve.jpg',
  // Fremantle Park, park in Fremantle
  'way/326318611 Fremantle Park, looking east.jpg',
  // Fremantle Workers Club, bar in Fremantle
  'way/121515447 Fremantle Park Centre from west.jpg',
  // Golden Bay Beach, beach in Golden Bay
  'way/421205703 Golden Bay, view from the foreshore, November 2019 01.jpg',
  // Goolugatup Heathcote, gallery in Applecross
  'way/46155215 Perth Makers Market at Goolugatup Heathcote, October 2026 09.jpg',
  // Government House Gardens, park in Perth
  'way/147056810 WAGovernmentHouse1crop gobeirne.JPG',
  // Grand Promenade Reserve, park in Bedford
  'way/145681829 Grand Promenade Reserve, Bedford, Western Australia 08.jpg',
  // Greenmount National Park, walk in Boya
  'relation/12947499 Padbury Road eastern border of park signage.jpg',
  // Harold Boas Gardens, park in West Perth
  'way/8112592 Harold Boas Gardens, Perth, June 2026 02.jpg',
  // Head of the Falls, lookout in Lesmurdie
  'node/849588481 Lesmurdie Falls, Lesmurdie Falls National Park, Western Australia.jpg',
  // Hilton Park, park in Hilton
  'way/291892389 Fremantle Rugby League Club.jpg',
  // Hourglass Reserve, park in Cooloongup
  'way/25007615 Hourglass Reserve, Cooloongup, November 2020 04.jpg',
  // Hyde Park, park in Highgate
  'way/4938194 AUS Perth, Vincent, Hyde Park 001.jpg',
  // Kings Park, park in Subiaco
  'relation/12949347 2025-12-23-Kings-Park-02.jpg',
  // Lake Cooloongup Reserve, walk in Cooloongup
  'relation/6990635 Xanthorrhoeas at Lake Cooloongup.jpg',
  // Lake Joondalup Park, park in Wanneroo
  'way/45773956 Eastern shore of Lake Joondalup, August 2026 03.jpg',
  // Lake Richmond Lookout, lookout in Shoalwater
  'node/1960897619 Lake Richmond panorama, March 2020.jpg',
  // Lake Walyungup Reserve, walk in Warnbro
  'relation/6938085 Fossil Thrombolites at Lake Walyungup, Rockingham Lakes Regional Park, June 2022 03.jpg',
  // Lathlain Park, park in Carlisle
  'way/28344860 Lathlain Park, October 2023 01.jpg',
  // Lesmurdie Falls National Park, walk in Lesmurdie
  'relation/12949309 Lesmurdie Falls, Lesmurdie Falls National Park, Western Australia.jpg',
  // Lighthouse, lookout in Sorrento
  'node/4557868190 Fire - panoramio (1).jpg',
  // Lotterywest Federation Walkway, walk in West Perth
  'relation/8890599 Lotterywest Federation Walkway (23377054084).jpg',
  // Madora Beach, beach in Singleton
  'way/421205705 Pat and Les Smith Viewing Area, Madora Beach, October 2021 01.jpg',
  // Mardalup Park, park in East Perth
  'way/151048764 2026-10-24-Matagarup-Bridge.jpg',
  'way/151048764 Claisebrook Cove parkrun, Perth, Western Australia November 2023.jpg',
  // Matilda Bay Reserve, walk in Crawley
  'relation/12939154 Matilda Bay, Perth - panoramio - Raki Man.jpg',
  // Moort-ak Waadiny / Wellington Square, park in East Perth
  'way/148717270 Wellington Square 04.jpg',
  // Mount Eliza Lookout, lookout in West Perth
  'node/1641032551 Kingsize Gazebo in Kings Park - panoramio.jpg',
  // Mueller Park, park in West Leederville
  'way/8076632 Mueller Park, Subiaco, Western Australia, May 2025 02.jpg',
  // National Park Falls, lookout in Hovea
  'node/8928481761 John Forrest Nationalpark.jpg',
  // Navy Club, bar in Fremantle
  'node/9352218062 Top deck bar at the Fremantle Navy Club.jpg',
  // Neerabup National Park, walk in Ridgewood
  'relation/9267078 OIC alkimos east vegetation 2007.jpg',
  // Newhaven Robot Park, park in Piara Waters
  'way/514049026 Robot Park.jpg',
  // Ngarkal Beach, beach in North Coogee
  'way/837343294 Ngarkal Beach, North Coogee, Western Australia, July 2024 03.jpg',
  // Norfolk Hotel, bar in Fremantle
  'way/47124138 Bar at Norfolk Hotel, Fremantle, 2022, 01.jpg',
  'way/47124138 Bar at Norfolk Hotel, Fremantle, 2022, 03.jpg',
  // North Cottesloe Beach, beach in Cottesloe
  'way/30759752 North Cottesloe beach.jpg',
  // North Mindarie Foreshore, walk in Mindarie
  'relation/2548567 Boys day out - panoramio (5).jpg',
  // Old Central Fire Station Heritage Centre, museum in Perth
  'node/13454089104 Meckering Earthquake exhibit, Perth Fire Museum - panoramio.jpg',
  'node/13454089104 Perth (AU), Perth Central Fire Station -- 2019 -- 0277.jpg',
  // Perth Park, park in Burswood
  'way/36958410 Perth Park, February 2026 01.jpg',
  // Peters Pool, beach in Cottesloe
  'way/30759701 Cottesloe Beach - Flickr - Nilsfried.jpg',
  // Piney Lakes Reserve, park in Winthrop
  'way/227291175 2025-11-10-Piney-Lakes-Reserve.jpg',
  // Point Heathcote Reserve, park in Applecross
  'way/499912409 Heathcote Hospital and Heathcote Pirate Playground, November 2020 03.jpg',
  'way/499912409 Heathcote Hospital lookout, November 2020.jpg',
  'way/499912409 Lookout at Goolugatup Heathcote, October 2026 05.jpg',
  // Radar Bunkers, lookout in Yanchep
  'node/5691965121 Yanchep Radar Bunker 3.jpg',
  // Raphael Park, park in Victoria Park
  'way/35089487 VP Raphael Park soccer pitch to Geddes.jpg',
  // Reabold Hill, lookout in City Beach
  'node/10948709883 2025-12-22-Reabold-Hill-03.jpg',
  // Riverside Gardens West, park in Ascot
  'way/50287674 Bayswater Brook at Riverside Gardens, December 2024 07.jpg',
  // Robin Reserve, park in Marmion
  'way/25374672 Sorrento Robin Park from Parnell and Warwick.jpg',
  // Rockingham Beach, beach in Rockingham
  'way/537717334 2021 Foreshore Triathlon Rockingham 05.jpg',
  'way/537717334 2021 Foreshore Triathlon Rockingham 06.jpg',
  // Safety Bay Beach, beach in Safety Bay
  'relation/6934651 Beached sailing boat at Tern Island Nature Reserve, Safety Bay, June 2022 01.jpg',
  // Scarborough Beach, beach in Scarborough
  'way/141331765 Brighton Beach - panoramio (1).jpg',
  // Scitech, museum in West Perth
  'node/13155709840 Puppet Theatre November 2016.jpg',
  'node/13155709840 Scitech Discoverland November 2016.jpg',
  // Serpentine Falls, lookout in Serpentine
  'node/3206271091 Serpentine Falls, December 2025.jpg',
  // Shelley Beach, beach in Shelley
  'way/239925456 2018-10-17-Shelley-Jetty.jpg',
  // Shirley Balla Swamp, walk in Banjup
  'way/720217550 Shirley Balla Swamp Reserve, September 2020 08.jpg',
  // Shoalwater Beach, beach in Shoalwater
  'way/1121198117 Beach access stairs at Shoalwater Islands Marine Park, November 2023 01.jpg',
  'way/1121198117 Shoalwater Bay, August 2020 05.jpg',
  // South Fremantle Dog Beach, beach in South Fremantle
  'way/1015827381 AUS Perth, Fremantle, South Beach 005.jpg',
  // South Trigg Beach, beach in Trigg
  'way/25498079 Trigg Beach (4469023960).jpg',
  // Supreme Court Gardens, park in Perth
  'way/4957439 Supreme Court Gardens, Perth, Western Australia.jpg',
  // The Local Hotel, bar in South Fremantle
  'way/876429011 High Voltage concert 02.jpg',
  // Trigg Beach, beach in Trigg
  'way/25498075 Trigg Beach (4469019546).jpg',
  // Two Rivers Lookout, lookout in West Perth
  'node/1640999149 A city awakening... (8078404631).jpg',
  // Two Rocks Marina, beach in Two Rocks
  'way/1304049991 Two Rocks South Beach, April 2026 02.jpg',
  // Valley Park, park in White Gum Valley
  'way/27403445 AUS Perth, Fremantle, Valley Park 010.jpg',
  // Walyunga National Park, walk in Brigadoon
  'relation/2972087 Long Pool, Walyunga National Park, September 2024 02.jpg',
  // Western Australian Maritime Museum, museum in Fremantle
  'way/47121746 Australia II pan.JPG',
  'way/47121746 Fremantle Maritime Museum and A Shed.jpg',
  // Whiteman Park, park in Cullacabardee
  'relation/19690642 Reflection of trees at sunset.jpg',
  // Woodman Point Regional Park, walk in Coogee
  'relation/7207590 Woodman Point Ammunition Jetty, August 2019 01.jpg',
])
