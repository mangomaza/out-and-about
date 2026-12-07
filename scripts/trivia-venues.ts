import type { Venue } from './fremantle-venues.ts'

export type { Venue }

// The trivia companies give a venue's street address or only its suburb, and most of their pubs
// aren't among the app's places, so these are the ones they listed on 7 Dec 2026, by the name the
// company gives them, each with its point from the OpenStreetMap element in the comment. A venue
// that isn't here or among the places gets left out, with the run's log naming it, so it's clear
// which one to add (ADR-051).
export const TRIVIA_VENUES = new Map<string, Venue>([
  // node/33133800
  ['Varsity Nedlands', { name: 'Varsity', lat: -31.98414, lon: 115.81516 }],
  // node/726375128
  [
    'Varsity Joondalup',
    { name: 'Varsity Bar', lat: -31.74171, lon: 115.76896 },
  ],
  // way/146396918
  ['Varsity Morley', { name: 'Varsity', lat: -31.89982, lon: 115.89793 }],
  // node/9793971317
  [
    'Varsity Fremantle',
    { name: 'Varsity Freo', lat: -32.05428, lon: 115.74886 },
  ],
  // way/149015690
  ['Varsity Northbridge', { name: 'Varsity', lat: -31.94619, lon: 115.85882 }],
  // node/12638175937
  [
    'Varsity Innaloo',
    { name: 'Varsity Innaloo', lat: -31.90482, lon: 115.79778 },
  ],
  // node/277361654
  [
    'Varsity Whitfords',
    { name: 'Varsity Whitfords', lat: -31.79678, lon: 115.75263 },
  ],
  // node/948148612, still The Eastern in OpenStreetMap, at the same 32-36 Helena Street
  [
    'Varsity Midland',
    { name: 'Varsity Midland', lat: -31.89012, lon: 116.00318 },
  ],
  // node/9710707917
  [
    'Fenway Subiaco',
    { name: 'Fenway Sports Bar', lat: -31.94859, lon: 115.82337 },
  ],
  // node/13208288147
  [
    'TGI Fridays Carousel',
    { name: 'TGI Fridays', lat: -32.02054, lon: 115.93774 },
  ],
  // node/14282094049
  [
    'The Queens Arms',
    { name: "The Queen's Arms", lat: -31.9516, lon: 115.85652 },
  ],
  // way/689115085
  [
    'Indian Ocean Hotel',
    { name: 'Indian Ocean Hotel', lat: -31.89656, lon: 115.75936 },
  ],
  // way/44038662, the building at 16 Gordon Street
  ['Brewdog Perth', { name: 'Brewdog Perth', lat: -31.94834, lon: 115.84737 }],
  // node/1350103897
  [
    'The Kardinya Tavern',
    { name: 'Kardinya Tavern', lat: -32.06809, lon: 115.8182 },
  ],
  // way/377969836
  [
    'The Guildford Hotel',
    { name: 'Guildford Hotel', lat: -31.89963, lon: 115.96854 },
  ],
  // node/7121776523
  ['Stories', { name: 'Stories Pourhouse', lat: -31.95066, lon: 115.85868 }],
  // way/225638062
  [
    'The Old Synagogue',
    { name: 'The Old Synagogue', lat: -32.0567, lon: 115.74988 },
  ],
  // way/1251431075
  ['Bicton Tavern', { name: 'Bicton Tavern', lat: -32.03572, lon: 115.78424 }],
  // node/895286387, 148 The Esplanade, the Rendezvous building it shares with The Lookout
  [
    'The Galway Hooker',
    { name: 'The Galway Hooker', lat: -31.89408, lon: 115.75704 },
  ],
  // node/895286387, 148 The Esplanade, the Rendezvous building it shares with The Galway Hooker
  ['The Lookout', { name: 'The Lookout', lat: -31.89408, lon: 115.75704 }],
  // node/11090797667
  ['Good Company', { name: 'Good Company', lat: -31.87722, lon: 115.7766 }],
  // way/824424180, Butler Central, the shopping centre it's in
  ['The Central', { name: 'The Central', lat: -31.63649, lon: 115.69943 }],
  // node/4118936691
  ['The Aviary', { name: 'The Aviary', lat: -31.95233, lon: 115.85776 }],
  // way/48592168
  ['Federal Hotel', { name: 'Federal Hotel', lat: -32.05479, lon: 115.74797 }],
  // node/6325499285, Otherside Brewing St Morris in OpenStreetMap, on McCoy Street in Myaree
  [
    'Otherside Brewhouse',
    { name: 'Otherside Brewhouse', lat: -32.04246, lon: 115.82106 },
  ],
  // node/33133801
  ['The Carine', { name: 'The Carine', lat: -31.84528, lon: 115.78749 }],
  // node/10072473659
  [
    'The Sporting Globe',
    { name: 'The Sporting Globe', lat: -31.96672, lon: 115.93493 },
  ],
  // node/13202515576
  [
    'The Alexander',
    { name: 'The Alexander Bar and Bistro', lat: -31.82688, lon: 115.87738 },
  ],
  // node/6298507766
  [
    'Victoria Park Hotel',
    { name: 'Victoria Park Hotel', lat: -31.97979, lon: 115.89964 },
  ],
  // way/57746299, 330 Carrington Street, the centre it shares with a Red Rooster
  [
    'Carrington’s Bar and Grill',
    { name: 'Carrington’s Bar and Grill', lat: -32.07565, lon: 115.78011 },
  ],
  // node/2201238108
  [
    'The Chase Bar & Bistro',
    { name: 'The Chase Bar and Bistro', lat: -32.33288, lon: 115.81365 },
  ],
  // way/147638420
  [
    'Molly’s Irish Pub Highgate',
    { name: "Molly's Irish Pub", lat: -31.93897, lon: 115.86962 },
  ],
  // node/13208288148
  [
    'The Waverley Brewhouse',
    { name: 'The Waverley Brewhouse', lat: -32.02031, lon: 115.93752 },
  ],
  // node/275807444
  [
    'Kalamunda Hotel',
    { name: 'The Kalamunda Hotel', lat: -31.97218, lon: 116.05979 },
  ],
  // node/14222257990, the address point at 102 Marmion Avenue
  ['Sunny Social', { name: 'Sunny Social', lat: -31.86923, lon: 115.76522 }],
  // node/9748648720
  ['Bad Apples', { name: 'Bad Apples', lat: -32.02097, lon: 115.83478 }],
  // node/1301835708, still The Principal in OpenStreetMap, at the same 23 Cale Street
  ['Midland Tavern', { name: 'Midland Tavern', lat: -31.8896, lon: 116.00716 }],
  // node/9778463518
  [
    'Molly’s East Victoria Park',
    { name: "Molly's Irish Pub", lat: -31.98291, lon: 115.90218 },
  ],
  // way/167089595
  [
    'The Windsor Hotel',
    { name: 'Windsor Hotel', lat: -31.97302, lon: 115.85243 },
  ],
  // node/6548780777
  ['Durty Nelly’s', { name: "Durty Nelly's", lat: -31.95179, lon: 115.85369 }],
  // node/4628836494
  ['Benny’s', { name: "Benny's", lat: -32.0554, lon: 115.74728 }],
  // node/11438515499
  [
    'Seasonal Brewing Co',
    { name: 'The Seasonal Brewing Co', lat: -31.93045, lon: 115.89252 },
  ],
  // way/275273238
  [
    'The Stirling Arms Hotel',
    { name: 'Stirling Arms', lat: -31.89968, lon: 115.97128 },
  ],
  // node/4264752595
  ['Empire Bar', { name: 'Empire Bar', lat: -31.96107, lon: 115.90233 }],
  // node/339627647
  [
    'Cottesloe Beach Hotel',
    { name: 'Cottesloe Beach Hotel', lat: -31.9947, lon: 115.75218 },
  ],
  // node/9748635720
  [
    'Quarter Acre Hotel',
    { name: 'The Quarter Acre', lat: -32.02115, lon: 115.83328 },
  ],
  // node/9310026245, the address point at 148 Scarborough Beach Road, Mount Hawthorn, though the page says Scarborough
  [
    'Street Eats Mt Hawthorn',
    { name: 'Street Eats Mt Hawthorn', lat: -31.92106, lon: 115.83907 },
  ],
  // way/147064386, the ibis at 334 Murray Street, which it's part of
  [
    'Chelsea Social',
    { name: 'Chelsea Social', lat: -31.95162, lon: 115.85578 },
  ],
  // node/3302028593
  ['Sandbar', { name: 'The Sandbar', lat: -31.8946, lon: 115.75654 }],
  // node/4549310290
  [
    'The Lucky Shag Waterfront Bar',
    { name: 'The Lucky Shag', lat: -31.9598, lon: 115.85877 },
  ],
  // node/9150552812
  [
    "Willi's Bar @ The Royal",
    { name: 'The Royal Hotel', lat: -31.95134, lon: 115.85785 },
  ],
  // way/153026533
  [
    'The Leederville Hotel',
    { name: 'Leederville Hotel', lat: -31.93723, lon: 115.84162 },
  ],
  // way/47432331
  ['The Left Bank', { name: 'Left Bank Hotel', lat: -32.03936, lon: 115.7615 }],
  // node/14098285205
  [
    'Blasta Brewing',
    { name: 'Blasta Beerhall', lat: -31.95973, lon: 115.90087 },
  ],
  // node/9778583131
  [
    'Boston Brewing',
    { name: 'Boston Brewing Co.', lat: -31.98073, lon: 115.90086 },
  ],
  // way/148366525
  ["Johnny Fox's", { name: "Johnny Fox's", lat: -31.94738, lon: 115.85503 }],
  // way/1027617303
  [
    'Gage Roads Brew Co',
    { name: 'Gage Roads Brewery', lat: -32.05405, lon: 115.74002 },
  ],
  // way/147399133
  ['The Elford', { name: 'The Elford', lat: -31.93468, lon: 115.87169 }],
  // way/580726555
  [
    'The Claremont Hotel',
    { name: 'The Claremont', lat: -31.9815, lon: 115.78094 },
  ],
  // node/1249801546
  ['Whale and Ale', { name: 'Whale+Ale', lat: -31.68948, lon: 115.71885 }],
  // way/863430139
  [
    'The Bayswater Hotel',
    { name: 'Bayswater Hotel', lat: -31.9174, lon: 115.91296 },
  ],
  // node/6322650585
  [
    'Otherside of Nowhere',
    { name: 'Otherside of Nowhere', lat: -31.94146, lon: 115.84197 },
  ],
  // node/5415383286
  [
    'Whitfords Brewing Company',
    { name: 'Whitfords Brewing Company', lat: -31.79635, lon: 115.74816 },
  ],
  // node/14226912501
  ['Social House', { name: 'Social House', lat: -31.89546, lon: 115.82786 }],
  // node/5214052021
  ['Ball & Chain', { name: 'Ball and Chain', lat: -32.05726, lon: 115.74579 }],
  // node/1113853154
  [
    'Northbridge Brewing Co',
    { name: 'Northbridge Brewing Company', lat: -31.94739, lon: 115.85728 },
  ],
  // way/922840319
  [
    'Clancy’s Fish Pub',
    { name: "Clancy's Fish Pub", lat: -32.01336, lon: 115.84841 },
  ],
  // way/145169231
  ['The Civic', { name: 'Civic Hotel', lat: -31.91737, lon: 115.8905 }],
  // way/1326236017
  [
    'Kingsley Tavern',
    { name: 'Kingsley Tavern', lat: -31.80751, lon: 115.78919 },
  ],
  // way/24990473, Sorrento Quay Boardwalk at Hillarys Boat Harbour
  [
    'PHat Brew Club - Hillarys',
    { name: 'PHat Brew Club', lat: -31.82447, lon: 115.74127 },
  ],
  // way/44163019
  [
    'PHat Brew Club - West Perth',
    { name: 'Phat Brew Club', lat: -31.94416, lon: 115.845 },
  ],
  // way/153184222, the Subiaco Hotel, at the same 465 Hay Street
  ['Subi Hotel', { name: 'Subiaco Hotel', lat: -31.94727, lon: 115.82429 }],
  // relation/4826917, 1244 Marmion Avenue, the Currambine Central block it shares with Grand Cinemas
  ['Piper’s Inn', { name: 'Piper’s Inn', lat: -31.74069, lon: 115.73965 }],
  // node/5579919668
  ['The Bentley', { name: 'Bentley Hotel', lat: -31.99977, lon: 115.91821 }],
  // way/146183414, 803 Beaufort Street, mapped as the "Ingelwood Hotel"
  [
    'Inglewood Hotel',
    { name: 'Inglewood Hotel', lat: -31.92514, lon: 115.8809 },
  ],
  // node/4607623589, mapped as "The Quarrie"
  ['The Quarie', { name: 'The Quarie', lat: -32.16026, lon: 115.84605 }],
  // node/997412920, the only pub on Templeton Crescent, still mapped as the Girrawheen Tavern
  ['The Newpark', { name: 'The Newpark', lat: -31.83685, lon: 115.83018 }],
  // These six aren't mapped at all, so each one's point is the middle of its street, which
  // OpenStreetMap has as short enough that it's within a few hundred metres of the pub: Syren
  // Street is 350 m long, Swan Bank Road 240 m, Mends Street 440 m, Goodwood Parade 750 m and
  // Palfrey Street 900 m. Amazon Drive is 1.8 km, but Baldivis had nothing else on a weeknight.
  [
    'Cheeky Monkey Brewing Co',
    { name: 'Cheeky Monkey Brewing Co', lat: -32.28835, lon: 115.7482 },
  ],
  ['The Hangar', { name: 'The Hangar', lat: -31.94915, lon: 115.90605 }],
  ['The Station', { name: 'The Station', lat: -31.9729, lon: 115.8522 }],
  [
    'Rocky Ridge Burswood',
    { name: 'Rocky Ridge Burswood', lat: -31.95825, lon: 115.89955 },
  ],
  ['Brabham Hotel', { name: 'Brabham Hotel', lat: -31.81985, lon: 115.9734 }],
  [
    'The White Horse Tavern',
    { name: 'The White Horse Tavern', lat: -32.31285, lon: 115.81435 },
  ],
  // way/1216666073, 48 Barry Marshall Parade, the closest mapped building to 11/44
  [
    'Bar Apothecary',
    { name: 'Bar Apothecary', lat: -32.06836, lon: 115.84714 },
  ],
  // node/13460498801, Last Drop Elizabethan Pub on Canns Road, Bedfordale
  [
    'Last Drop Elizabethan',
    { name: 'Last Drop Elizabethan', lat: -32.14084, lon: 116.03567 },
  ],
  // way/1339831213, the middle of Richardson Street, about 390 m end to end. No. 25 isn't mapped.
  [
    'Serpentine Falls Tavern',
    { name: 'Serpentine Falls Tavern', lat: -32.3602, lon: 115.9761 },
  ],
  // way/253553711
  [
    'Secret Harbour Golf Links',
    { name: 'Secret Harbour Golf Links', lat: -32.40804, lon: 115.74912 },
  ],
  // Quiz Meisters' list only gives the suburb, but each venue's own page has its address
  // node/13762976487, The Berwick Bar and Kitchen at the same 15 Hill View Terrace
  ['Baillie Hill', { name: 'Baillie Hill', lat: -31.99337, lon: 115.90823 }],
  // 27 Welwyn Avenue, between the post office at 15 (node/4594138904) and 33 (node/2147471961)
  ["Henry M's", { name: "Henry M's", lat: -32.01531, lon: 115.86853 }],
  // way/4828215, Karrinyup Shopping Centre, which is 200 Karrinyup Road
  ['Ciao Dandy', { name: 'Ciao Dandy', lat: -31.87698, lon: 115.77922 }],
  // 61 Key Largo Drive isn't mapped, so this is 36 (node/9572098291), the middle of a street that's
  // 700 m end to end
  [
    "Dave & Buster's Clarkson",
    { name: "Dave & Buster's", lat: -31.69024, lon: 115.7191 },
  ],
])
