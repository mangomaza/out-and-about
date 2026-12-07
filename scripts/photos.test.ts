import { describe, expect, it } from 'vitest'
import type { Place } from '../src/place.ts'
import {
  type Claim,
  type FileInfo,
  type StoredPhoto,
  authorOf,
  checkPhoto,
  creditOf,
  imageOf,
  uncheckedPhotos,
  withFoundPhotos,
  withPhotos,
} from './photos.ts'

const claim = (value: string, rank: Claim['rank'] = 'normal'): Claim => ({
  rank,
  mainsnak: { datavalue: { value } },
})

describe('imageOf', () => {
  it('takes the preferred image over the first one', () => {
    expect(
      imageOf([claim('First.jpg'), claim('Preferred.jpg', 'preferred')]),
    ).toBe('Preferred.jpg')
  })

  it('never takes a deprecated image', () => {
    expect(imageOf([claim('Old.jpg', 'deprecated')])).toBeUndefined()
    expect(imageOf([claim('Old.jpg', 'deprecated'), claim('New.jpg')])).toBe(
      'New.jpg',
    )
  })
})

describe('authorOf', () => {
  it("takes the name out of a link to the uploader's page", () => {
    expect(
      authorOf(
        '<a href="//commons.wikimedia.org/wiki/User:Calistemon" title="User:Calistemon">Calistemon</a>',
      ),
    ).toBe('Calistemon')
  })

  it('keeps the words around the link and decodes entities', () => {
    expect(
      authorOf(
        'Photograph by <a href="//commons.wikimedia.org/wiki/User:Gobeirne">Greg O&#039;Beirne</a> &amp; friends',
      ),
    ).toBe("Photograph by Greg O'Beirne & friends")
  })

  it("joins a name that's split across two links", () => {
    expect(
      authorOf(
        '<a href="//commons.wikimedia.org/wiki/User:Gnangarra">Gnan</a><a href="//commons.wikimedia.org/wiki/User_talk:Gnangarra">garra</a>',
      ),
    ).toBe('Gnangarra')
  })

  it('drops the User: from a bare username', () => {
    expect(authorOf('User:Moondyne')).toBe('Moondyne')
  })

  it('counts an unknown author as no author, hidden copy and all', () => {
    expect(
      authorOf(
        'Unknown author<span style="display: none;">Unknown author</span>',
      ),
    ).toBeUndefined()
    expect(authorOf(undefined)).toBeUndefined()
  })
})

describe('creditOf', () => {
  it("drops a Photo: label, a footnote and the sculptor, leaving John Forrest's photographer", () => {
    expect(
      creditOf(
        'Photo: Nachoman-au Statue: Edgar Bertram Mackennal (1863 - 1931)[1]',
      ),
    ).toBe('Nachoman-au')
  })

  it('drops the camera note after a name', () => {
    expect(creditOf('Sam Wilson (taken with Panasonic Lumix DMC-FT1)')).toBe(
      'Sam Wilson',
    )
    expect(
      creditOf(
        'Sam Wilson (taken with LG G3; for more information, see samwilson.id.au/Bentley_Library)',
      ),
    ).toBe('Sam Wilson')
  })

  it('drops a Photograph by, which the card already says', () => {
    expect(creditOf("Photograph by Greg O'Beirne")).toBe("Greg O'Beirne")
  })

  it("leaves a credit alone when it can't tell which part is the photographer", () => {
    for (const credit of [
      'Calistemon',
      'Jim Owens (Wiki Takes Fremantle participant)',
      'David Stanley from Nanaimo, Canada',
      'Statue: Edgar Bertram Mackennal',
      'Photo:',
      '(taken with LG G3)',
    ]) {
      expect(creditOf(credit)).toBe(credit)
    }
  })
})

const ARTIST = '<a href="//commons.wikimedia.org/wiki/User:Evad37">Evad37</a>'

function fileInfo(
  overrides: Partial<FileInfo> = {},
  meta: Record<string, string | undefined> = {},
): FileInfo {
  const extmetadata = Object.fromEntries(
    Object.entries({
      License: 'cc-by-sa-4.0',
      LicenseShortName: 'CC BY-SA 4.0',
      LicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      Artist: ARTIST,
      ...meta,
    }).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, { value }]],
    ),
  )
  return {
    title: 'File:Cottesloe Beach.jpg',
    mime: 'image/jpeg',
    width: 4000,
    height: 3000,
    sha1: '2de1d58d3b51bc780d65d75e3f37e272cd46f917',
    thumburl: 'https://upload.wikimedia.org/960px-Cottesloe_Beach.jpg',
    thumbwidth: 960,
    thumbheight: 720,
    descriptionurl:
      'https://commons.wikimedia.org/wiki/File:Cottesloe_Beach.jpg',
    extmetadata,
    ...overrides,
  }
}

const reason = (info: FileInfo) => {
  const checked = checkPhoto(info)
  return 'dropped' in checked ? checked.dropped : undefined
}

describe('checkPhoto', () => {
  it('keeps a JPEG with its credit, named after its sha1 and the thumbnail width', () => {
    expect(checkPhoto(fileInfo())).toEqual({
      photo: {
        title: 'Cottesloe Beach.jpg',
        file: '2de1d58d3b51bc780d65d75e3f37e272cd46f917-960.jpg',
        width: 960,
        height: 720,
        author: 'Evad37',
        licence: 'CC BY-SA 4.0',
        licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
        source: 'https://commons.wikimedia.org/wiki/File:Cottesloe_Beach.jpg',
      },
      url: 'https://upload.wikimedia.org/960px-Cottesloe_Beach.jpg',
    })
  })

  it('keeps CC0, public domain, CC BY and CC BY-SA in any version', () => {
    for (const code of [
      'cc0',
      'pd',
      'cc-by-4.0',
      'cc-by-2.5-au',
      'cc-by-sa-2.0',
      'cc-by-sa-3.0-migrated',
    ]) {
      expect(reason(fileInfo({}, { License: code }))).toBeUndefined()
    }
  })

  it('drops NC, ND, GFDL and licences Commons has no code for', () => {
    for (const code of [
      'cc-by-nc-sa-4.0',
      'cc-by-nc-2.0',
      'cc-by-nd-4.0',
      'gfdl',
      'attribution',
      undefined,
    ]) {
      expect(reason(fileInfo({}, { License: code }))).toMatch(/^licence/)
    }
  })

  it('drops a CC BY photo with no author or licence link, but not a public domain one', () => {
    expect(reason(fileInfo({}, { Artist: undefined }))).toBe(
      'no author to credit',
    )
    expect(reason(fileInfo({}, { Artist: 'Unknown author' }))).toBe(
      'no author to credit',
    )
    expect(reason(fileInfo({}, { LicenseUrl: undefined }))).toBe(
      'no licence link',
    )
    const publicDomain = checkPhoto(
      fileInfo(
        {},
        {
          License: 'pd',
          LicenseShortName: 'Public domain',
          LicenseUrl: undefined,
          Artist: undefined,
        },
      ),
    )
    expect(publicDomain).toMatchObject({
      photo: { licence: 'Public domain' },
    })
  })

  it("drops a PNG, anything under 800 px wide and panoramas, which can't fill a card", () => {
    expect(reason(fileInfo({ mime: 'image/png' }))).toBe('not a JPEG')
    expect(reason(fileInfo({ width: 756, height: 1024 }))).toBe(
      'under 800 px wide',
    )
    expect(reason(fileInfo({ width: 5000, height: 1119 }))).toBe('a panorama')
    expect(reason(fileInfo({ width: 4000, height: 2000 }))).toBeUndefined()
  })

  it("gives the original's size when it's narrower than the thumbnail", () => {
    // Commons sends the original then, but still says 960 wide
    const checked = checkPhoto(
      fileInfo({ width: 857, height: 427, thumbwidth: 960, thumbheight: 478 }),
    )
    expect(checked).toMatchObject({ photo: { width: 857, height: 427 } })
  })
})

const place = (id: string, wikidata?: string): Place => ({
  id,
  kind: 'beach',
  name: id,
  lat: -32,
  lon: 115.75,
  wikidata,
})

const stored: StoredPhoto = {
  title: 'Cottesloe Beach.jpg',
  file: 'abc-960.jpg',
  width: 960,
  height: 720,
  author: 'Evad37',
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  source: 'https://commons.wikimedia.org/wiki/File:Cottesloe_Beach.jpg',
}

describe('withPhotos', () => {
  it("gives a place the photo of its Wikidata item, under the app's photos/ with the encode settings in its name", () => {
    const [beach] = withPhotos(
      [place('way/1', 'Q1')],
      { Q1: stored },
      new Set(),
    )
    expect(beach.photo).toEqual({
      src: 'photos/abc-960-4x3-720-q35.webp',
      width: 720,
      height: 540,
      author: 'Evad37',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Cottesloe_Beach.jpg',
    })
  })

  it('gives every piece with the same Wikidata item the same photo', () => {
    const places = withPhotos(
      [place('way/1', 'Q1'), place('relation/2', 'Q1')],
      { Q1: stored },
      new Set(),
    )
    expect(places.map(({ photo }) => photo?.src)).toEqual([
      'photos/abc-960-4x3-720-q35.webp',
      'photos/abc-960-4x3-720-q35.webp',
    ])
  })

  it('leaves out places with no photo and photos on the skip list', () => {
    const places = withPhotos(
      [place('way/1'), place('way/2', 'Q2'), place('way/3', 'Q1')],
      { Q1: stored },
      new Set(['Cottesloe Beach.jpg']),
    )
    expect(places.map(({ photo }) => photo)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it("credits the photographer and not their camera, like on Little Creatures' photo", () => {
    const [littleCreatures] = withPhotos(
      [place('node/214886160', 'Q6649673')],
      {
        Q6649673: {
          ...stored,
          author: 'Sam Wilson (taken with Panasonic Lumix DMC-FT1)',
        },
      },
      new Set(),
    )
    expect(littleCreatures.photo?.author).toBe('Sam Wilson')
  })

  it("skips one place's photo by its id and keeps it for another place with the same item", () => {
    const places = withPhotos(
      [place('way/1', 'Q1'), place('way/2', 'Q1')],
      { Q1: stored },
      new Set(['way/2']),
    )
    expect(places.map(({ photo }) => photo?.author)).toEqual([
      stored.author,
      undefined,
    ])
  })
})

const found: StoredPhoto = {
  ...stored,
  title: 'North Cottesloe from the groyne.jpg',
  file: 'def-960.jpg',
}

describe('withFoundPhotos', () => {
  const lookups = {
    'way/1': { checked: '2026-12-14', photo: found },
    'way/2': { checked: '2026-12-14' },
  }
  const checked = new Set(['way/1 North Cottesloe from the groyne.jpg'])

  it("ships a photo the search found once it's on the allow-list for that place", () => {
    const [beach] = withFoundPhotos(
      [place('way/1')],
      lookups,
      checked,
      new Set(),
    )
    expect(beach.photo).toMatchObject({
      src: 'photos/def-960-4x3-720-q35.webp',
      author: 'Evad37',
    })
  })

  it("leaves a found photo off until it's been checked", () => {
    const [beach] = withFoundPhotos(
      [place('way/1')],
      lookups,
      new Set(),
      new Set(),
    )
    expect(beach.photo).toBeUndefined()
  })

  it("doesn't ship a photo checked for one place on a different place", () => {
    const [beach] = withFoundPhotos(
      [place('way/3')],
      { 'way/3': { checked: '2026-12-14', photo: found } },
      checked,
      new Set(),
    )
    expect(beach.photo).toBeUndefined()
  })

  it('never puts a found photo over a Wikidata one', () => {
    const [withWikidata] = withPhotos(
      [place('way/1', 'Q1')],
      { Q1: stored },
      new Set(),
    )
    const [beach] = withFoundPhotos([withWikidata], lookups, checked, new Set())
    expect(beach.photo?.src).toBe('photos/abc-960-4x3-720-q35.webp')
  })

  it("credits the photographer and not the sculptor, like on John Forrest's statue", () => {
    const statue: StoredPhoto = {
      ...found,
      title: 'John Forrest statue.jpg',
      author:
        'Photo: Nachoman-au Statue: Edgar Bertram Mackennal (1863 - 1931)[1]',
    }
    const [johnForrest] = withFoundPhotos(
      [place('way/1254678039')],
      { 'way/1254678039': { checked: '2026-12-07', photo: statue } },
      new Set(['way/1254678039 John Forrest statue.jpg']),
      new Set(),
    )
    expect(johnForrest.photo?.author).toBe('Nachoman-au')
  })

  it('leaves off a checked photo that has gone on the skip list', () => {
    const [beach] = withFoundPhotos(
      [place('way/1')],
      lookups,
      checked,
      new Set([found.title]),
    )
    expect(beach.photo).toBeUndefined()
  })
})

describe('uncheckedPhotos', () => {
  it('lists the found photos that are neither checked nor skipped', () => {
    const lookups = {
      'way/1': { checked: '2026-12-14', photo: found },
      'way/2': { checked: '2026-12-14' },
      'way/3': { checked: '2026-12-14', photo: { ...found, title: 'A.jpg' } },
      'way/4': { checked: '2026-12-14', photo: { ...found, title: 'B.jpg' } },
    }
    const unchecked = uncheckedPhotos(
      lookups,
      new Set(['way/1 North Cottesloe from the groyne.jpg']),
      new Set(['B.jpg']),
    )
    expect(unchecked).toEqual([
      { placeId: 'way/3', photo: expect.objectContaining({ title: 'A.jpg' }) },
    ])
  })
})
