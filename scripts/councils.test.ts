import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { addDays, toPerthIso } from '../src/perth-time.ts'
import {
  COUNCILS,
  type Council,
  type Listing,
  calendarUrl,
  cardsIn,
  cardsUrl,
  councilEvents,
  creditFor,
  dueBy,
  filedUnder,
  frequencyOf,
  hotboxesIn,
  isAnOuting,
  listedIn,
  priceOf,
  readEventPage,
  searchUrl,
  sessionOn,
  tidyName,
  toEvents,
  typeOf,
  venueFromPlaces,
} from './councils.ts'
import type { Place } from '../src/place.ts'

const [stirling, wanneroo, joondalup, kwinana] = COUNCILS

// Event pages saved from the sites on 7 Dec 2026, trimmed to the title, the cost, any list of
// dates and the add to calendar block, and the first few events of each site's search. Joondalup's
// pages keep their map's point, and its cards are nine of the 138 it listed. Kwinana's listing is
// nine of its 75 cards with their days from its calendar, and each topic's search has only those.
const page = (slug: string) =>
  readFileSync(
    new URL(`./fixtures/councils/${slug}.html`, import.meta.url),
    'utf8',
  )
const listingOf = (council: Council): Listing =>
  JSON.parse(
    readFileSync(
      new URL(
        `./fixtures/councils/${council.id}-listing.json`,
        import.meta.url,
      ),
      'utf8',
    ),
  )
const listedFor = (council: Council, name: string) => {
  const listed = listedIn(listingOf(council), council.site).find(
    (item) => item.name === name,
  )
  if (!listed) throw new Error(`no ${name} in the ${council.id} fixture`)
  return listed
}

describe('listedIn', () => {
  it("reads each event's page, next day, words for when, categories and venue from Stirling's search", () => {
    const [market] = listedIn(listingOf(stirling), stirling.site)
    expect(market).toEqual({
      url: 'https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar/scarborough-farmer-s-market',
      name: "Scarborough Farmer's Market",
      nextDay: '2026-12-05',
      frequency: 'Saturdays weekly, 8.00am - 12.00 noon',
      categories: ['Community', 'Families', 'Health and wellbeing'],
      venue: 'Scarborough Primary School',
      fullyBooked: false,
    })
  })

  it("takes Wanneroo's venue from its list of venues", () => {
    expect(listedFor(wanneroo, 'Wanneroo swap meet').venue).toBe(
      'Wanneroo Showgrounds',
    )
  })

  it('has no venue when the listing leaves it blank', () => {
    expect(listedFor(stirling, 'Karrinyup SwapMart').venue).toBeUndefined()
  })

  it("skips events with no title, ones linking off the council's site, and a listing with no events", () => {
    const listing: Listing = {
      Data: [
        { ArticleTitle: '', PageUrl: '/a' },
        { ArticleTitle: 'Elsewhere', PageUrl: 'https://example.com/b' },
        { ArticleTitle: 'Here', PageUrl: '/c', ArticleReleaseDate: 'soon' },
      ],
    }
    expect(listedIn(listing, stirling.site)).toEqual([
      expect.objectContaining({
        url: `${stirling.site}/c`,
        nextDay: undefined,
        categories: [],
      }),
    ])
    expect(listedIn({ Data: null }, stirling.site)).toEqual([])
  })
})

const joondalupCards = (): { htmlResult: string } =>
  JSON.parse(
    readFileSync(
      new URL('./fixtures/councils/joondalup-cards.json', import.meta.url),
      'utf8',
    ),
  )
const cardFor = (name: string) => {
  const listed = cardsIn(joondalupCards().htmlResult, joondalup.site).find(
    (item) => item.name === name,
  )
  if (!listed) throw new Error(`no ${name} in the joondalup fixture`)
  return listed
}

describe('cardsIn', () => {
  it("reads each card's page, name, categories, words for when and venue from Joondalup's cards", () => {
    const cards = cardsIn(joondalupCards().htmlResult, joondalup.site)
    expect(cards).toHaveLength(9)
    expect(cards[1]).toEqual({
      url: 'https://www.joondalup.wa.gov.au/whats-on/events-calendar/lake-joondalup-parkrun-1af770d2b91027cc35fd230c9a042e61',
      name: 'Lake Joondalup Parkrun',
      frequency: 'Every Saturday morning 8am',
      categories: ['Community event'],
      venue: 'Neil Hawkins Park',
      fullyBooked: false,
    })
  })

  it("takes the next day from a date, and the whole name from the card's label rather than its cut short title", () => {
    expect(cardFor('Discovery Session - Merry Christmas jazz show')).toEqual(
      expect.objectContaining({
        nextDay: '2026-12-15',
        frequency: 'Tuesday, 15 Dec 2026',
        categories: ['Library', 'Music and concerts'],
      }),
    )
    expect(
      cardFor("Valentine's Concert: Disco Wonderland: A Night at Studio 54")
        .nextDay,
    ).toBe('2027-02-11')
    expect(cardFor('Lake Joondalup Parkrun').nextDay).toBeUndefined()
    expect(
      cardFor('Coastcare Week - Free Family Discovery Morning').venue,
    ).toBe('Iluka Foreshore Park')
  })

  it("skips a card linking off the council's site, and a page with no cards", () => {
    const card = (href: string) =>
      `<article class="card"><a href="${href}" class="hotbox" aria-label="Event Title: Elsewhere. Category: Community event. Event Date: Sunday, 13 Dec 2026. Event Venue: Somewhere. Read more."><div class="tags"><span>Community event</span></div></a></article>`
    expect(cardsIn(card('https://example.com/a'), joondalup.site)).toEqual([])
    expect(cardsIn('', joondalup.site)).toEqual([])
  })
})

describe('tidyName', () => {
  it("drops a subtitle that's already in the venue, and turns the rest into a colon", () => {
    expect(tidyName('Food trucks | Butler', 'Kingsbridge Park, Butler')).toBe(
      'Food trucks',
    )
    expect(
      tidyName(
        'Underneath/Overlooked | Nonni day',
        'Wanneroo Regional Gallery',
      ),
    ).toBe('Underneath/Overlooked: Nonni day')
    expect(
      tidyName(
        'Alkimos Aquatic Recreation Centre | Community celebration',
        'Alkimos Aquatic Recreation Centre',
      ),
    ).toBe('Alkimos Aquatic Recreation Centre: Community celebration')
    expect(tidyName('Wanneroo Wonderland', 'Wanneroo Showgrounds')).toBe(
      'Wanneroo Wonderland',
    )
  })

  it('tidies the name as the listing is read', () => {
    const [trucks] = listedIn(
      {
        Data: [
          {
            ArticleTitle: 'Food trucks | Butler',
            PageUrl:
              '/things-to-do/event-calendar/food-trucks-kingsbridge-park-butler',
            Venues: ['Kingsbridge Park, Butler'],
          },
        ],
      },
      wanneroo.site,
    )
    expect(trucks.name).toBe('Food trucks')
  })
})

describe('dueBy', () => {
  it('keeps the events next on by the last day, and any with no next day', () => {
    const listed = listedIn(listingOf(stirling), stirling.site)
    const names = dueBy(listed, '2026-12-17').map(({ name }) => name)
    expect(names).toContain("Scarborough Farmer's Market")
    expect(names).not.toContain('Movie Night - Robin Hood')
  })
})

const kwinanaListing = (): { htmlResult: string; Calendar: object[] } =>
  JSON.parse(
    readFileSync(
      new URL('./fixtures/councils/kwinana-listing.json', import.meta.url),
      'utf8',
    ),
  )
const hotboxFor = (name: string, today = '2026-12-07') => {
  const { htmlResult, Calendar } = kwinanaListing()
  const listed = hotboxesIn(htmlResult, Calendar, kwinana.site, today).find(
    (item) => item.name === name,
  )
  if (!listed) throw new Error(`no ${name} in the kwinana fixture`)
  return listed
}

describe('hotboxesIn', () => {
  it("reads each card's page, name and venue, with every day Kwinana's calendar has it on", () => {
    const { htmlResult, Calendar } = kwinanaListing()
    const cards = hotboxesIn(htmlResult, Calendar, kwinana.site, '2026-12-07')
    expect(cards).toHaveLength(9)
    expect(hotboxFor('Carols by Twilight (Christmas Carols)')).toEqual({
      url: 'https://www.kwinana.wa.gov.au/city-life/things-to-do/what-s-on/2026/december/carols-by-twilight-(christmas-carols)',
      name: 'Carols by Twilight (Christmas Carols)',
      nextDay: '2026-12-11',
      frequency: '11 Dec 2026',
      categories: [],
      venue: 'Calista Oval',
      fullyBooked: false,
    })
    expect(hotboxFor('Lolly Run 2026').frequency).toBe(
      '17 Dec 2026, 18 Dec 2026, 19 Dec 2026, 20 Dec 2026, 21 Dec 2026, 22 Dec 2026, 23 Dec 2026',
    )
  })

  it('takes the next day from today on, and has none once every day has gone', () => {
    const cafe = hotboxFor('Forget Me Not Memory Cafe')
    expect(cafe.nextDay).toBe('2026-12-08')
    expect(cafe.frequency).toBe(
      '8 Sep 2026, 13 Oct 2026, 10 Nov 2026, 8 Dec 2026, 12 Jan 2027',
    )
    expect(
      hotboxFor('Forget Me Not Memory Cafe', '2027-02-01').nextDay,
    ).toBeUndefined()
  })

  it("files a community group's listing that's on more than one day under community groups, and tidies the name", () => {
    expect(hotboxFor('Foodbank').categories).toEqual(['Community group'])
    expect(hotboxFor('Device Advice').categories).toEqual([])
    expect(hotboxFor('Mums Who Move: Healthy Lifestyles').venue).toBe(
      'Thomas Kelly Pavilion',
    )
    expect(hotboxFor('Christmas Lights Trail 2026').venue).toBeUndefined()
  })

  it("skips a card linking off the council's site, and a page with no cards", () => {
    const card = `<a class="hotbox events" href="https://example.com/a"><h3><span></span>Elsewhere</h3></a>`
    expect(hotboxesIn(card, [], kwinana.site, '2026-12-07')).toEqual([])
    expect(hotboxesIn('', [], kwinana.site, '2026-12-07')).toEqual([])
  })
})

describe('isAnOuting', () => {
  it("keeps the councils' festivals and shows, and markets and films whatever they're filed under", () => {
    expect(isAnOuting('Wanneroo Wonderland', ['Signature Events'])).toBe(true)
    expect(
      isAnOuting("Scarborough Farmer's Market", ['Health and wellbeing']),
    ).toBe(true)
    expect(isAnOuting('Movie Night - Robin Hood', ['School holidays'])).toBe(
      true,
    )
    expect(
      isAnOuting('Perth Folk and Roots Club Xmas Show', [
        'Music and festivals',
      ]),
    ).toBe(true)
    expect(isAnOuting('Wanneroo swap meet', ['Community-led'])).toBe(true)
  })

  it("keeps Joondalup's music and concerts, even at the library", () => {
    expect(
      isAnOuting('Discovery Session - A not so silent night', [
        'Library',
        'Music and concerts',
      ]),
    ).toBe(true)
  })

  it('leaves out library sessions, clubs, groups, crafts and council business', () => {
    expect(isAnOuting('Tech help', ['Technology', 'Libraries'])).toBe(false)
    expect(isAnOuting('Osborne Seniors Club', ['Health and wellbeing'])).toBe(
      false,
    )
    expect(isAnOuting('Junior chess club', ['Youth'])).toBe(false)
    expect(isAnOuting('Knitters group', ['Arts and culture'])).toBe(false)
    expect(
      isAnOuting('Christmas Craft for Children: Decorative Sun Catcher', [
        'Children',
        'Christmas',
      ]),
    ).toBe(false)
    expect(isAnOuting('Ordinary Council Meeting | December 2026', [])).toBe(
      false,
    )
    expect(isAnOuting('Council Agenda Briefing', ['Council'])).toBe(false)
    expect(isAnOuting('Resume help', ['Libraries'])).toBe(false)
    expect(
      isAnOuting('Personal and spiritual development classes', ['Libraries']),
    ).toBe(false)
  })

  it('keeps community celebrations and visits from Santa, even at the library', () => {
    expect(
      isAnOuting('Alkimos Aquatic Recreation Centre | Community celebration', [
        'Council',
        'Sport and recreation',
      ]),
    ).toBe(true)
    expect(isAnOuting('Once upon a community celebration', ['Libraries'])).toBe(
      true,
    )
    expect(isAnOuting('Santa and his elf', ['Libraries'])).toBe(true)
  })

  it("draws the same line through Canning's and Subiaco's own categories", () => {
    expect(isAnOuting('Christmas Carols Concert 2026', ['City Events'])).toBe(
      true,
    )
    expect(isAnOuting('Shelley Food Trucks Night', ['Community Events'])).toBe(
      true,
    )
    expect(
      isAnOuting('Subi Night Market 2026-27', [
        'Family',
        'Food & Drink',
        'Seasonal & Holiday',
      ]),
    ).toBe(true)
    expect(
      isAnOuting('Repair Lab - December 2026', [
        'CREEC',
        'Waste and Sustainability',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Pump Track Skills', [
        'Children and Youth',
        'Waste and Sustainability',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Rusty Riders', ['Adults', 'Waste and Sustainability']),
    ).toBe(false)
    expect(
      isAnOuting('Christmas community lunch', [
        'Family',
        'Community & Culture',
        'Religion & Spirituality',
        'Health & Wellness',
      ]),
    ).toBe(false)
    expect(
      isAnOuting("What's wrong with my plants?!", [
        'Family',
        'Business & Professional',
        'Community & Culture',
        'Home & Lifestyle',
        'Hobbies & Special Interest',
        'School Activities',
      ]),
    ).toBe(false)
  })

  it("draws the same line through Kwinana's topics, and leaves out community groups' sessions and fitness classes even when the name sounds like a show", () => {
    expect(
      isAnOuting('Christmas in Kwinana', [
        'Markets and Outdoor',
        'Art, Music and Culture',
        'Major Events',
      ]),
    ).toBe(true)
    expect(
      isAnOuting('Christmas Lights Trail 2026', ['Markets and Outdoor']),
    ).toBe(true)
    expect(
      isAnOuting('Mums Who Move: Healthy Lifestyles', [
        'Health Fitness and Wellbeing',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Device Advice', ['Libraries and Community Centres']),
    ).toBe(false)
    expect(isAnOuting('Foodbank', ['Community group'])).toBe(false)
    expect(
      isAnOuting('Monday Night - Wellard Card & Boardgames', [
        'Community group',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Thursday - The Singing Ukes', [
        'Art, Music and Culture',
        'Community group',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Dance-Based Fitness (Friday AM): Healthy Lifestyles', [
        'Health Fitness and Wellbeing',
      ]),
    ).toBe(false)
    expect(
      isAnOuting('Sensory Circus – Parents & Bubs (0–2 years)', [
        'Art, Music and Culture',
        'Health Fitness and Wellbeing',
      ]),
    ).toBe(false)
    expect(isAnOuting('Carols by Twilight (Christmas Carols)', [])).toBe(true)
  })

  it("leaves out everything at Canning's Hillview centre, even the choirs and the folk dance", () => {
    expect(
      isAnOuting('Perth Latino Choir', ['Community Events', 'Hillview']),
    ).toBe(false)
    expect(
      isAnOuting('Estonian Folk Dance', [
        'Community Events',
        'Workshops and Programs',
        'Hillview',
      ]),
    ).toBe(false)
  })
})

describe('filedUnder', () => {
  it('counts an event at a library as filed under the library', () => {
    expect(filedUnder([], 'Subiaco Library')).toEqual(['Library'])
    expect(
      isAnOuting('Nintendo Switch Session', filedUnder([], 'Subiaco Library')),
    ).toBe(false)
    expect(
      isAnOuting(
        'Forget Me Not Memory Cafe (December)',
        filedUnder(['Community Events'], 'Riverton Library'),
      ),
    ).toBe(false)
    expect(filedUnder(['City Events'], 'Civic Amphitheatre')).toEqual([
      'City Events',
    ])
  })
})

describe('sessionOn', () => {
  it('puts the times on the day in Perth', () => {
    const session = sessionOn('2026-12-12', '17:30:00', '20:30:00')
    expect(session && toPerthIso(session.start)).toBe(
      '2026-12-12T17:30:00+08:00',
    )
    expect(session && toPerthIso(session.end)).toBe('2026-12-12T20:30:00+08:00')
  })

  it('ends a night that goes past midnight the next day', () => {
    const session = sessionOn('2026-12-31', '20:00:00', '00:30:00')
    expect(session && toPerthIso(session.end)).toBe('2027-01-01T00:30:00+08:00')
  })

  it("has nothing when the times don't say when it's on", () => {
    expect(sessionOn('2026-12-12', '00:00:00', '00:00:00')).toBeUndefined()
    expect(sessionOn('2026-12-12', '', '20:30:00')).toBeUndefined()
    expect(sessionOn('soon', '17:30:00', '20:30:00')).toBeUndefined()
  })
})

describe('typeOf', () => {
  it('goes by the name first, then kids for an event filed under children or families', () => {
    expect(typeOf('Movie Night - Robin Hood', ['Families'])).toBe('film')
    expect(typeOf('Wanneroo Wonderland', ['Families'])).toBe('kids')
    expect(typeOf('Santa and his elf', ['Libraries'])).toBe('kids')
    expect(typeOf('Needle to Thread - Mend', ['Community-led'])).toBeUndefined()
  })

  it("takes live music from Subiaco's Music category when the name doesn't say", () => {
    expect(
      typeOf('sunset@subi - Randa and the Soul Kingdom', [
        'Music',
        'Community & Culture',
        'Family',
      ]),
    ).toBe('live music')
    expect(typeOf('Subi Night Market 2026-27', ['Music', 'Family'])).toBe(
      'market',
    )
  })
})

describe('readEventPage', () => {
  it("reads Stirling's first and last day and times from its Google Calendar link, and its cost", () => {
    expect(readEventPage(page('scarborough-farmer-s-market'))).toEqual({
      from: { day: '2026-12-12', minutes: 8 * 60 },
      to: { day: '2027-03-12', minutes: 12 * 60 },
      cost: 'Free',
    })
  })

  it("reads Wanneroo's from its add to calendar dialog", () => {
    expect(readEventPage(page('the-magic-of-christmas'))).toEqual({
      from: { day: '2026-12-07', minutes: 17 * 60 + 30 },
      to: { day: '2026-12-30', minutes: 20 * 60 + 30 },
      cost: 'Child: 4 to 13: $6 | Adult 14+: $8',
    })
  })

  it("reads Joondalup's from its add to calendar button, with its cost and the point on its map", () => {
    expect(readEventPage(page('lake-joondalup-parkrun'))).toEqual({
      from: { day: '2026-12-12', minutes: 8 * 60 },
      to: { day: '2026-12-19', minutes: 9 * 60 },
      cost: 'Free',
      point: { lat: -31.7434503, lon: 115.7755061 },
      suitableFor: ['All ages'],
    })
    expect(
      readEventPage(page('discovery-session-merry-christmas-jazz-show')).cost,
    ).toBe('$5')
  })

  it('reads who a Joondalup page says it suits', () => {
    expect(readEventPage(page('table-tennis')).suitableFor).toEqual(['Seniors'])
    expect(
      readEventPage(page('discovery-session-merry-christmas-jazz-show'))
        .suitableFor,
    ).toEqual(['Adults'])
    expect(
      readEventPage(page('the-magic-of-christmas')).suitableFor,
    ).toBeUndefined()
  })

  it('has no point when the page has no map', () => {
    expect(
      readEventPage(page('scarborough-farmer-s-market')).point,
    ).toBeUndefined()
    const blank = page('lake-joondalup-parkrun').replace(
      /data-latitude="[^"]*"/,
      'data-latitude=""',
    )
    expect(readEventPage(blank).point).toBeUndefined()
  })

  it('reads the days a page lists under its dates heading', () => {
    expect(
      readEventPage(page('food-trucks-kingsbridge-park-butler')).dates,
    ).toBe(
      'Fortnightly on a Friday, 4.30pm to 8.30pm: 16 and 30 October 2026 13 and 27 November 2026 11 December 2026 22 January 2027 5 and 19 February 2027 5 and 19 March 2027 2, 16 and 30 April 2027',
    )
    expect(readEventPage(page('down-to-earth-upcycle-market')).dates).toContain(
      'Sunday 13 December 2026 - 9:00am - 1:00pm',
    )
    expect(readEventPage(page('wanneroo-wonderland')).dates).toBeUndefined()
  })

  it('reads the dates under a label written the other ways the pages write it', () => {
    const trucks = page('food-trucks-kingsbridge-park-butler')
    const label = '<h3>Kingsbridge Park, Butler dates</h3>'
    const marangaroo = trucks.replace(
      label,
      '<p><strong>Cabrini Park, Marangaroo dates</strong></p>',
    )
    const landsdale = trucks.replace(
      label,
      '<h3>Warradale Park, Landsdale<strong>&nbsp;dates</strong></h3>',
    )
    for (const html of [marangaroo, landsdale]) {
      expect(readEventPage(html).dates).toMatch(
        /^Fortnightly on a Friday, .* 11 December 2026 /,
      )
    }
    // The section heading above the venues isn't a label for the days
    const details = trucks.replace(label, '<h2>Venues and dates details</h2>')
    expect(readEventPage(details).dates).toBeUndefined()
  })

  it("reads Kwinana's from its add to calendar dialog, with its cost and the point on its map", () => {
    expect(readEventPage(page('carols-by-twilight'))).toEqual({
      from: { day: '2026-12-11', minutes: 19 * 60 },
      to: { day: '2026-12-11', minutes: 20 * 60 },
      cost: 'Free',
      point: { lat: -32.2433688, lon: 115.8091528 },
    })
    const lollyRun = readEventPage(page('lolly-run-2026'))
    expect(lollyRun.cost).toBe('FREE')
    expect(lollyRun.point).toBeUndefined()
  })

  it('has no cost when the page leaves it out', () => {
    expect(readEventPage(page('wanneroo-wonderland')).cost).toBe('')
  })

  it("throws on a page with no calendar, so it's counted as failed", () => {
    expect(() => readEventPage('<h1>Access denied</h1>')).toThrow('no calendar')
  })
})

describe('priceOf', () => {
  it('is free when it says so, paid from the cheapest price, and not sure otherwise', () => {
    expect(priceOf('Free')).toEqual({ price: 'free' })
    expect(priceOf('Child: 4 to 13: $6 | Adult 14+: $8')).toEqual({
      price: 'paid',
      priceFrom: 6,
    })
    expect(priceOf('Free entry, rides from $5')).toEqual({
      price: 'paid',
      priceFrom: 5,
    })
    expect(priceOf('See event listing')).toEqual({ price: 'unknown' })
    expect(priceOf('')).toEqual({ price: 'unknown' })
  })
})

describe('frequencyOf', () => {
  it("reads Wanneroo's weekday on its own as every week, and leaves a dated one alone", () => {
    expect(frequencyOf('Sunday, 6am to 11am')).toBe('Every Sunday, 6am to 11am')
    expect(frequencyOf('Saturday 12 December, 4pm to 8pm')).toBe(
      'Saturday 12 December, 4pm to 8pm',
    )
    expect(frequencyOf('Saturdays weekly, 8.00am - 12.00 noon')).toBe(
      'Saturdays weekly, 8.00am - 12.00 noon',
    )
  })

  it("can't say the days of something fortnightly or monthly", () => {
    expect(
      frequencyOf('Thursdays fortnightly, 10.00am - 12.30pm'),
    ).toBeUndefined()
    expect(
      frequencyOf('The last Saturday of each month, 9.30am - 12.30pm'),
    ).toBeUndefined()
  })
})

describe('toEvents', () => {
  const showgrounds = {
    name: 'Wanneroo Showgrounds',
    lat: -31.75736,
    lon: 115.80396,
  }
  const schoolOval = {
    name: 'Scarborough Primary School',
    lat: -31.89697,
    lon: 115.76708,
  }

  it('gives a weekly market a session every week from its first day to its last, linking back to its page', () => {
    const listed = listedFor(stirling, "Scarborough Farmer's Market")
    const { events } = toEvents(
      stirling,
      listed,
      schoolOval,
      readEventPage(page('scarborough-farmer-s-market')),
    )
    // Every Saturday from 12 Dec to 6 Mar, the last one before 12 Mar
    expect(events).toHaveLength(13)
    expect(events[0]).toEqual({
      id: 'stirling:scarborough-farmer-s-market:2026-12-12T08:00',
      kind: 'event',
      name: "Scarborough Farmer's Market",
      type: 'market',
      start: '2026-12-12T08:00:00+08:00',
      end: '2026-12-12T12:00:00+08:00',
      allDay: false,
      venue: 'Scarborough Primary School',
      lat: -31.89697,
      lon: 115.76708,
      price: 'free',
      url: listed.url,
      source: 'stirling',
      credit: 'Events from the City of Stirling',
    })
    expect(events.map(({ start }) => start.slice(0, 10)).slice(0, 3)).toEqual([
      '2026-12-12',
      '2026-12-19',
      '2026-12-26',
    ])
  })

  it("gives Wanneroo's Sunday swap meet a session every Sunday", () => {
    const { events } = toEvents(
      wanneroo,
      listedFor(wanneroo, 'Wanneroo swap meet'),
      showgrounds,
      readEventPage(page('wanneroo-swap-meet')),
    )
    expect(events.slice(0, 2).map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-13T06:00:00+08:00', '2026-12-13T11:00:00+08:00'],
      ['2026-12-20T06:00:00+08:00', '2026-12-20T11:00:00+08:00'],
    ])
    expect(events[0].price).toBe('unknown')
  })

  it('gives a one-off its one session', () => {
    const { events } = toEvents(
      wanneroo,
      listedFor(wanneroo, 'Wanneroo Wonderland'),
      showgrounds,
      readEventPage(page('wanneroo-wonderland')),
    )
    expect(events.map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-12T16:00:00+08:00', '2026-12-12T20:00:00+08:00'],
    ])
  })

  it("goes by the days a page lists when the listing only says it's on various dates", () => {
    const trucks = toEvents(
      wanneroo,
      {
        url: 'https://www.wanneroo.wa.gov.au/things-to-do/event-calendar/food-trucks-kingsbridge-park-butler',
        name: 'Food trucks | Butler',
        frequency: 'Various dates, see event listing',
        categories: ['Community-led'],
        venue: 'Kingsbridge Park, Butler',
        fullyBooked: false,
      },
      { name: 'Kingsbridge Park, Butler', lat: -31.64661, lon: 115.7045 },
      readEventPage(page('food-trucks-kingsbridge-park-butler')),
    )
    expect(
      trucks.events.slice(0, 3).map(({ start, end }) => [start, end]),
    ).toEqual([
      ['2026-12-11T16:30:00+08:00', '2026-12-11T20:30:00+08:00'],
      ['2027-01-22T16:30:00+08:00', '2027-01-22T20:30:00+08:00'],
      ['2027-02-05T16:30:00+08:00', '2027-02-05T20:30:00+08:00'],
    ])

    const market = toEvents(
      stirling,
      listedFor(stirling, 'Down To Earth - Upcycle Market'),
      { name: 'Main Street Piazza', lat: -31.9, lon: 115.82 },
      readEventPage(page('down-to-earth-upcycle-market')),
    )
    expect(market.events.map(({ start }) => start.slice(0, 10))).toEqual([
      '2026-12-13',
      '2027-01-31',
      '2027-02-28',
      '2027-03-28',
      '2027-04-25',
      '2027-05-30',
    ])
  })

  it('gives a Kwinana event a session on each day its calendar has, and nothing but the facts', () => {
    const { events } = toEvents(
      kwinana,
      {
        ...hotboxFor('Lolly Run 2026'),
        frequency: '17 Dec 2026, 19 Dec 2026, 23 Dec 2026',
      },
      { name: 'Calista Oval', lat: -32.24, lon: 115.81 },
      readEventPage(page('lolly-run-2026')),
    )
    expect(events.map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-17T17:00:00+08:00', '2026-12-17T20:00:00+08:00'],
      ['2026-12-19T17:00:00+08:00', '2026-12-19T20:00:00+08:00'],
      ['2026-12-23T17:00:00+08:00', '2026-12-23T20:00:00+08:00'],
    ])
    // Its name, when and where, its price and a link back, with no description or picture
    expect(Object.keys(events[0]).sort()).toEqual([
      'allDay',
      'credit',
      'end',
      'id',
      'kind',
      'lat',
      'lon',
      'name',
      'price',
      'source',
      'start',
      'type',
      'url',
      'venue',
    ])
  })

  it("leaves out a run of weeks that doesn't say which days, with why", () => {
    expect(
      toEvents(
        wanneroo,
        listedFor(wanneroo, 'The Magic of Christmas'),
        showgrounds,
        readEventPage(page('the-magic-of-christmas')),
      ),
    ).toEqual({ events: [], leftOut: 'no days' })
  })
})

describe('venueFromPlaces', () => {
  const park = (
    id: string,
    name: string,
    suburb: string,
    lat: number,
    lon: number,
  ): Place => ({ id, kind: 'park', name, lat, lon, suburb })
  const places: Place[] = [
    park('way/835244122', 'Kingsbridge Park', 'Butler', -31.6466, 115.7045),
    park('way/175441581', 'Cabrini Park', 'Marangaroo', -31.8309, 115.8254),
    park('way/745178249', 'Splendid Park', 'Yanchep', -31.5409, 115.6373),
    // Two parks with the one name in Wanneroo, and one in Joondalup next door
    park('way/1', 'Central Park', 'Butler', -31.64, 115.7),
    park('way/2', 'Central Park', 'Clarkson', -31.68, 115.73),
    park('way/3', 'Hillarys Park', 'Hillarys', -31.81, 115.74),
    { id: 'node/4', kind: 'cafe', name: 'The Piazza', lat: -31.6, lon: 115.7 },
  ]

  it("finds a venue among the app's parks by its name and the suburb after the comma", () => {
    expect(
      venueFromPlaces('Kingsbridge Park, Butler', places, wanneroo.suburbs),
    ).toEqual({
      name: 'Kingsbridge Park, Butler',
      lat: -31.6466,
      lon: 115.7045,
    })
    expect(
      venueFromPlaces('Cabrini Park, Marangaroo', places, wanneroo.suburbs),
    ).toEqual(expect.objectContaining({ lat: -31.8309 }))
    expect(venueFromPlaces('Splendid Park', places, wanneroo.suburbs)).toEqual(
      expect.objectContaining({ lat: -31.5409 }),
    )
  })

  it("only matches in the council's own suburbs, and only when one place does", () => {
    expect(
      venueFromPlaces('Kingsbridge Park, Butler', places, stirling.suburbs),
    ).toBeUndefined()
    expect(
      venueFromPlaces('Hillarys Park', places, wanneroo.suburbs),
    ).toBeUndefined()
    expect(
      venueFromPlaces('Central Park', places, wanneroo.suburbs),
    ).toBeUndefined()
    expect(
      venueFromPlaces('Central Park, Clarkson', places, wanneroo.suburbs),
    ).toEqual(expect.objectContaining({ lat: -31.68 }))
    expect(
      venueFromPlaces('Kingsbridge Park, Merriwa', places, wanneroo.suburbs),
    ).toBeUndefined()
  })

  it("doesn't match a cafe or anything else that isn't open space", () => {
    expect(
      venueFromPlaces('The Piazza', places, wanneroo.suburbs),
    ).toBeUndefined()
  })
})

describe('councilEvents', () => {
  const quiet = { pauseMs: 0, log: () => {} }
  const today = toPerthIso(new Date()).slice(0, 10)
  const nextMonth = toPerthIso(addDays(new Date(), 30)).slice(0, 10)

  // Stirling's search with the first six events next on today, and the movie night next month
  function listingFromToday(): Listing {
    const listing = listingOf(stirling)
    return {
      ...listing,
      Data: listing.Data?.map((item, index) => ({
        ...item,
        ArticleReleaseDate: `${index < 6 ? today : nextMonth}T00:00:00`,
      })),
    }
  }

  type Parameter = { key: string; values: { value: string }[] }

  function fakeSite(
    listings: (Listing | { htmlResult: string } | number)[],
    eventPages: Record<string, string | number>,
    topics: Record<string, { htmlResult: string }> = {},
  ) {
    const calls: {
      url: string
      method: string
      headers: Headers
      body?: { page?: number; skip?: number; PG?: number; PR?: Parameter[] }
    }[] = []
    let inFlight = 0
    let mostInFlight = 0
    const fetcher = async (url: string, init?: RequestInit) => {
      const body =
        typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      calls.push({
        url,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
        body,
      })
      inFlight += 1
      mostInFlight = Math.max(mostInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 1))
      inFlight -= 1
      const topic = body?.PR?.find(
        ({ key }: Parameter) => key === 'EventCategories',
      )?.values[0].value
      if (url === calendarUrl(kwinana) && topic) {
        return Response.json(topics[topic] ?? { htmlResult: '' })
      }
      if (
        url === searchUrl(stirling) ||
        url === cardsUrl(joondalup) ||
        url === calendarUrl(kwinana)
      ) {
        const listed = listings[(body?.page ?? body?.PG ?? 1) - 1] ?? 503
        return typeof listed === 'number'
          ? new Response('', { status: listed })
          : Response.json(listed)
      }
      const slug = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
      const html = eventPages[slug]
      if (html === undefined || typeof html === 'number') {
        return new Response('', { status: Number(html ?? 404) })
      }
      return new Response(html)
    }
    return { calls, fetcher, mostInFlight: () => mostInFlight }
  }

  const pages = {
    'scarborough-farmer-s-market': page('scarborough-farmer-s-market'),
    'the-sandpit-by-wazouk': page('the-sandpit-by-wazouk'),
    'perth-folk-and-roots-club-xmas-show-with-the-jukes-and-dilip-parekh': page(
      'perth-folk-and-roots-club-xmas-show',
    ),
  }

  it("searches the way the council's own page does, then fetches the pages of the outings it can place, one at a time", async () => {
    const site = fakeSite([listingFromToday()], pages)
    const events = await councilEvents(stirling, quiet).fetchEvents(
      site.fetcher,
    )

    const [search, ...pageCalls] = site.calls
    expect(search.method).toBe('POST')
    expect(search.headers.get('Content-Type')).toBe('application/json')
    expect(JSON.parse(search.headers.get('SearchParam') ?? '')).toEqual([
      { key: 'classname', values: ['AWPT.Event'], or: 'true', operator: 'eq' },
      { key: 'searchindexes', values: ['events'], or: 'true', operator: 'eq' },
    ])
    expect(search.body).toEqual({ take: 200, skip: 0, page: 1, pageSize: 200 })
    expect(search.headers.get('User-Agent')).toBe(
      'out-and-about (https://github.com/mangomaza/out-and-about)',
    )
    // The seniors club isn't an outing, Down To Earth's venue and the SwapMart's blank one aren't
    // in the table, and the movie night is next month
    expect(pageCalls.map(({ url }) => url)).toEqual([
      'https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar/scarborough-farmer-s-market',
      'https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar/the-sandpit-by-wazouk',
      'https://www.stirling.wa.gov.au/attractions-and-recreation/arts-and-events/events-calendar/perth-folk-and-roots-club-xmas-show-with-the-jukes-and-dilip-parekh',
    ])
    expect(site.mostInFlight()).toBe(1)
    expect(new Set(events.map(({ source }) => source))).toEqual(
      new Set(['stirling']),
    )
    expect(events.every(({ credit }) => credit === creditFor(stirling))).toBe(
      true,
    )
    expect(events.find(({ name }) => name.startsWith('Perth Folk'))).toEqual(
      expect.objectContaining({
        start: '2026-12-13T17:00:00+08:00',
        venue: 'Inglewood Bowling and Sports Club',
      }),
    )
  })

  it('logs what it left out and why', async () => {
    const lines: string[] = []
    const site = fakeSite([listingFromToday()], pages)
    await councilEvents(stirling, {
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    expect(lines.join('\n')).toContain(
      'not outings or full, left out: Osborne Seniors Club',
    )
    expect(lines.join('\n')).toContain(
      'Main Street Piazza (Down To Earth - Upcycle Market)',
    )
    expect(lines.join('\n')).toContain('none (Karrinyup SwapMart)')
  })

  it("places a venue the table doesn't have when it's one of the app's parks", async () => {
    const lines: string[] = []
    const site = fakeSite([listingFromToday()], {
      ...pages,
      'down-to-earth-upcycle-market': page('down-to-earth-upcycle-market'),
    })
    // Say the piazza were a park the app has, in Osborne Park
    const piazza: Place = {
      id: 'way/5',
      kind: 'park',
      name: 'Main Street Piazza',
      lat: -31.9,
      lon: 115.82,
      suburb: 'Osborne Park',
    }
    const events = await councilEvents(stirling, {
      pauseMs: 0,
      log: (line) => lines.push(line),
      places: [piazza],
    }).fetchEvents(site.fetcher)
    expect(lines.join('\n')).toContain(
      "venues found among the app's parks: Main Street Piazza",
    )
    expect(events.find(({ name }) => name.startsWith('Down To Earth'))).toEqual(
      expect.objectContaining({
        start: '2026-12-13T09:00:00+08:00',
        venue: 'Main Street Piazza',
        lat: -31.9,
      }),
    )
  })

  it('skips a page that fails and keeps the rest', async () => {
    const site = fakeSite([listingFromToday()], {
      ...pages,
      'scarborough-farmer-s-market': 500,
    })
    const events = await councilEvents(stirling, quiet).fetchEvents(
      site.fetcher,
    )
    expect(new Set(events.map(({ name }) => name))).toEqual(
      new Set([
        'The Sandpit by WAZouk',
        'Perth Folk and Roots Club Xmas Show with The Jukes and Dilip Parekh',
      ]),
    )
  })

  it('throws when every page fails, so the run warns and ships the other sources', async () => {
    const site = fakeSite([listingFromToday()], {})
    await expect(
      councilEvents(stirling, quiet).fetchEvents(site.fetcher),
    ).rejects.toThrow('every event page failed, like answered 404')
  })

  it('throws when the search fails or sends no list', async () => {
    await expect(
      councilEvents(stirling, quiet).fetchEvents(fakeSite([503], {}).fetcher),
    ).rejects.toThrow('answered 503')
    await expect(
      councilEvents(stirling, quiet).fetchEvents(
        fakeSite([{ Data: null }], {}).fetcher,
      ),
    ).rejects.toThrow('sent no events list')
  })

  it('asks for the next page while a full one comes back, up to three', async () => {
    const full: Listing = {
      Data: Array.from({ length: 200 }, (_, index) => ({
        ArticleTitle: `Event ${index}`,
        PageUrl: `/events/${index}`,
        ArticleReleaseDate: `${nextMonth}T00:00:00`,
      })),
      Total: 1000,
    }
    const site = fakeSite([full, full, full, full], {})
    await councilEvents(stirling, quiet).fetchEvents(site.fetcher)
    expect(site.calls.map(({ body }) => body?.skip)).toEqual([0, 200, 400])
  })

  // Joondalup's cards, with Santa and the Valentine's concert well after the window
  function cardsFromToday() {
    const { htmlResult } = joondalupCards()
    return {
      htmlResult: htmlResult
        .replaceAll('23 Dec 2026', '23 Dec 2099')
        .replaceAll('11 Feb 2027', '11 Feb 2099'),
    }
  }

  const parkrun = 'lake-joondalup-parkrun-1af770d2b91027cc35fd230c9a042e61'
  const joondalupPages = {
    [parkrun]: page('lake-joondalup-parkrun'),
    'coastcare-week-free-family-discovery-morning': page(
      'coastcare-week-free-family-discovery-morning',
    ),
    'discovery-session-merry-christmas-jazz-show': page(
      'discovery-session-merry-christmas-jazz-show',
    ),
    'table-tennis': page('table-tennis'),
  }

  it("asks for Joondalup's cards the way its own page does, then fetches every outing's page and places it on the page's map", async () => {
    const site = fakeSite([cardsFromToday()], joondalupPages)
    const events = await councilEvents(joondalup, quiet).fetchEvents(
      site.fetcher,
    )

    const [cards, ...pageCalls] = site.calls
    expect(cards.url).toBe('https://www.joondalup.wa.gov.au/search/htmlresult')
    expect(cards.method).toBe('POST')
    expect(cards.headers.get('Content-Type')).toBe('application/json')
    expect(cards.body).toEqual(
      expect.objectContaining({ SI: 'Events', PS: 200, PG: 1 }),
    )
    // The youth truck, the council meeting and the sold out show aren't outings, and Santa and the
    // Valentine's concert are after the window. There's no table of Joondalup's venues.
    expect(
      pageCalls.map(({ url }) => new URL(url).pathname.split('/').pop()),
    ).toEqual([
      parkrun,
      'coastcare-week-free-family-discovery-morning',
      'discovery-session-merry-christmas-jazz-show',
      'table-tennis',
    ])
    expect(site.mostInFlight()).toBe(1)
    expect(
      events.find(({ name }) => name === 'Lake Joondalup Parkrun'),
    ).toEqual(
      expect.objectContaining({
        id: `joondalup:${parkrun}:2026-12-12T08:00`,
        start: '2026-12-12T08:00:00+08:00',
        venue: 'Neil Hawkins Park',
        lat: -31.7434503,
        lon: 115.7755061,
        price: 'free',
        source: 'joondalup',
        credit: 'Events from the City of Joondalup',
      }),
    )
    expect(
      events.find(({ name }) => name.startsWith('Discovery Session')),
    ).toEqual(
      expect.objectContaining({
        start: '2026-12-15T10:00:00+08:00',
        venue: 'Joondalup Library',
        price: 'paid',
        priceFrom: 5,
      }),
    )
  })

  it("leaves out a page that's only for seniors, the same as Stirling's senior category", async () => {
    const lines: string[] = []
    const site = fakeSite([cardsFromToday()], joondalupPages)
    const events = await councilEvents(joondalup, {
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)
    // Joondalup files the seniors' table tennis at Mildenhall under Community event
    expect(events.some(({ name }) => name === 'Table tennis')).toBe(false)
    expect(lines.join('\n')).toContain(
      'only for seniors, left out: Table tennis',
    )
  })

  it("goes by the app's parks when a page has no map, and leaves it out when they don't have the venue either", async () => {
    const noMap = page('lake-joondalup-parkrun').replace(
      /<div class="googlemapcontainer[\s\S]*?<\/div>/,
      '',
    )
    const site = () =>
      fakeSite([cardsFromToday()], { ...joondalupPages, [parkrun]: noMap })
    const neilHawkins: Place = {
      id: 'way/6',
      kind: 'park',
      name: 'Neil Hawkins Park',
      lat: -31.74,
      lon: 115.77,
      suburb: 'Joondalup',
    }

    const placed = await councilEvents(joondalup, {
      ...quiet,
      places: [neilHawkins],
    }).fetchEvents(site().fetcher)
    expect(
      placed.find(({ name }) => name === 'Lake Joondalup Parkrun'),
    ).toEqual(
      expect.objectContaining({ venue: 'Neil Hawkins Park', lat: -31.74 }),
    )

    const lines: string[] = []
    const unplaced = await councilEvents(joondalup, {
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site().fetcher)
    expect(unplaced.some(({ name }) => name === 'Lake Joondalup Parkrun')).toBe(
      false,
    )
    expect(lines.join('\n')).toContain(
      'no map on the page and an unknown venue, left out: Neil Hawkins Park (Lake Joondalup Parkrun)',
    )
  })

  const kwinanaTopics: Record<string, { htmlResult: string }> = JSON.parse(
    readFileSync(
      new URL('./fixtures/councils/kwinana-topics.json', import.meta.url),
      'utf8',
    ),
  )
  const carols = 'carols-by-twilight-(christmas-carols)'
  const kwinanaPages = {
    [carols]: page('carols-by-twilight'),
    'christmas-in-kwinana': page('christmas-in-kwinana'),
    'lolly-run-2026': page('lolly-run-2026'),
  }

  it("asks for Kwinana's cards and calendar the way its own page does, then each topic, then fetches the outings' pages and places them on the page's map", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    vi.setSystemTime(new Date('2026-12-07T12:00:00+08:00'))
    const lines: string[] = []
    const site = fakeSite([kwinanaListing()], kwinanaPages, kwinanaTopics)
    const events = await councilEvents(kwinana, {
      pauseMs: 0,
      log: (line) => lines.push(line),
    }).fetchEvents(site.fetcher)

    const [cards, ...rest] = site.calls
    expect(cards.url).toBe('https://www.kwinana.wa.gov.au/aapi/advancesearchV2')
    expect(cards.method).toBe('POST')
    expect(cards.headers.get('Content-Type')).toBe('application/json')
    const compact = '20261207'
    const inACentury = `${Number(compact.slice(0, 4)) + 100}${compact.slice(4)}`
    expect(cards.body).toEqual(
      expect.objectContaining({ OB: 'PossibleDateStart ASC', PS: 200, PG: 1 }),
    )
    expect(cards.body?.PR).toEqual(
      expect.arrayContaining([
        {
          key: 'PossibleDateEnd',
          values: [{ value: `DATERANGE=[${compact} TO ${inACentury}]` }],
        },
        { key: 'searchindexes', values: [{ value: 'Events' }] },
      ]),
    )
    const topicCalls = rest.slice(0, 7)
    expect(
      topicCalls.map(({ body }) => body?.PR?.at(-1)?.values[0].value),
    ).toEqual([
      'EnvironmentAndSustainability',
      'HealthFitnessAndWellbeing',
      'LibrariesAndCommunityCentres',
      'BusinessAndProfessional',
      'MarketsAndOutdoor',
      'ArtMusicAndCulture',
      'MajorEvents',
    ])
    // The library's and the fitness sessions and the foodbank aren't outings, the lights trail has
    // no venue, and New Year's Eve is after the window
    expect(
      rest.slice(7).map(({ url }) => new URL(url).pathname.split('/').pop()),
    ).toEqual(['christmas-in-kwinana', carols, 'lolly-run-2026'])
    expect(site.mostInFlight()).toBe(1)
    expect(
      events.map(({ name, start, end, venue, lat, lon, price, type }) => ({
        name,
        start,
        end,
        venue,
        lat,
        lon,
        price,
        type,
      })),
    ).toEqual([
      {
        name: 'Carols by Twilight (Christmas Carols)',
        start: '2026-12-11T19:00:00+08:00',
        end: '2026-12-11T20:00:00+08:00',
        venue: 'Calista Oval',
        lat: -32.2433688,
        lon: 115.8091528,
        price: 'free',
        type: 'live music',
      },
    ])
    expect(events[0]).toEqual(
      expect.objectContaining({
        id: `kwinana:${carols}:2026-12-11T19:00`,
        url: `https://www.kwinana.wa.gov.au/city-life/things-to-do/what-s-on/2026/december/${carols}`,
        source: 'kwinana',
        credit: 'Events from the City of Kwinana',
      }),
    )
    const log = lines.join('\n')
    expect(log).toContain(
      'not outings or full, left out: Forget Me Not Memory Cafe, Device Advice, Foodbank, Mums Who Move: Healthy Lifestyles',
    )
    expect(log).toContain(
      'unknown venues, left out: none (Christmas Lights Trail 2026)',
    )
    expect(log).toContain('no days to go by, left out: Christmas in Kwinana')
    expect(log).toContain(
      'no map on the page and an unknown venue, left out: City of Kwinana (Lolly Run 2026)',
    )
  })
})
