import { deflateRawSync, crc32 } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import type { Place } from '../src/place.ts'
import type { Fetcher } from './events.ts'
import { withChainHours, fetchChains } from './all-the-places.ts'

const suburbs = [{ lat: -31.9, lon: 115.9, name: 'Morley' }]
const hours = 'Mo-Su 07:00-14:00'
const branch = (
  ref: string,
  extra: Record<string, string> = {},
  lon = 115.9,
) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, -31.9] },
  properties: { ref, brand: 'Jamaica Blue', opening_hours: hours, ...extra },
})

// A real local header and central entry for each member. Use a Zip64 offset
// even for a tiny file so a test never needs to allocate 4 GB.
function archive(zip64: boolean) {
  const files: Buffer[] = []
  const entries: Buffer[] = []
  let offset = 0
  const members = [
    [
      'jamaica_blue_au',
      0,
      [
        branch('1', { name: 'Morley', brand: 'Jamaica Blue Australia' }),
        branch('2', { amenity: 'fast_food' }),
        branch('3', { name: 'Jamaica Blue BP Service Station' }),
        branch('4', {}, 130),
        branch('5', { amenity: 'fuel' }),
        branch('8', { brand: 'Ampol', name: 'Jamaica Blue' }),
      ],
    ],
    ['chatime_au', 8, [branch('6', { brand: 'Chatime' })]],
    [
      'alh_hotels_au',
      8,
      [branch('9', { name: 'Balmoral Hotel', brand: 'ALH Hotels' })],
    ],
    [
      'australian_venue_company_au',
      0,
      [
        branch('10', {
          name: 'The Guildford Hotel',
          brand: 'Australian Venue Co',
        }),
      ],
    ],
    ['other', 0, [branch('7')]],
  ] as const
  for (const [spider, method, features] of members) {
    const name = Buffer.from('output/' + spider + '.geojson')
    const raw = Buffer.from(
      JSON.stringify({ type: 'FeatureCollection', features }),
    )
    const data = method === 8 ? deflateRawSync(raw) : raw
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(45, 4)
    header.writeUInt16LE(method, 8)
    header.writeUInt32LE(crc32(raw), 14)
    header.writeUInt32LE(data.length, 18)
    header.writeUInt32LE(raw.length, 22)
    header.writeUInt16LE(name.length, 26)
    header.writeUInt16LE(4, 28)
    files.push(header, name, Buffer.alloc(4), data)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50)
    header.copy(entry, 6, 4, 28)
    const extra = Buffer.alloc(zip64 ? 12 : 0)
    if (zip64) {
      extra.writeUInt16LE(1)
      extra.writeUInt16LE(8, 2)
      extra.writeBigUInt64LE(BigInt(offset), 4)
    }
    entry.writeUInt16LE(extra.length, 30)
    entry.writeUInt32LE(zip64 ? 0xffffffff : offset, 42)
    entries.push(entry, name, extra)
    offset += header.length + name.length + 4 + data.length
  }
  const directory = Buffer.concat(entries)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(members.length, 8)
  end.writeUInt16LE(members.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(zip64 ? 0xffffffff : offset, 16)
  if (!zip64) return Buffer.concat([...files, directory, end])
  const record = Buffer.alloc(56)
  record.writeUInt32LE(0x06064b50)
  record.writeBigUInt64LE(44n, 4)
  record.writeBigUInt64LE(BigInt(members.length), 24)
  record.writeBigUInt64LE(BigInt(members.length), 32)
  record.writeBigUInt64LE(BigInt(directory.length), 40)
  record.writeBigUInt64LE(BigInt(offset), 48)
  const locator = Buffer.alloc(20)
  locator.writeUInt32LE(0x07064b50)
  locator.writeBigUInt64LE(BigInt(offset + directory.length), 8)
  locator.writeUInt32LE(1, 16)
  return Buffer.concat([...files, directory, record, locator, end])
}

function ranges(zip: Buffer): Fetcher {
  return async (url, init) => {
    if (url === 'https://data.alltheplaces.xyz/runs/latest.json')
      return Response.json({ output_url: 'https://example.org/latest.zip' })
    expect(url).toBe('https://example.org/latest.zip')
    const range = new Headers(init?.headers).get('Range')
    const [, first, last] = /^bytes=(\d*)-(\d+)$/.exec(range ?? '') ?? []
    if (!last) throw new Error('Expected a range')
    const start = first ? Number(first) : Math.max(0, zip.length - Number(last))
    const end = first ? Number(last) : zip.length - 1
    return new Response(Uint8Array.from(zip.subarray(start, end + 1)), {
      status: 206,
      headers: {
        'Content-Range': 'bytes ' + start + '-' + end + '/' + zip.length,
      },
    })
  }
}

it.each([true, false])(
  'reads stored and deflated branches by range (Zip64 %s), named by brand, skipping other spiders, servos, fast food and points outside Perth',
  async (zip64) => {
    const branches = await fetchChains(ranges(archive(zip64)), suburbs)
    expect(branches).toMatchObject([
      {
        id: 'atp/jamaica_blue_au/1',
        kind: 'cafe',
        name: 'Jamaica Blue',
        brand: 'Jamaica Blue',
        suburb: 'Morley',
        openingHours: hours,
      },
      { id: 'atp/chatime_au/6', kind: 'dessert', treat: 'bubble tea' },
      {
        id: 'atp/alh_hotels_au/9',
        kind: 'bar',
        name: 'Balmoral Hotel',
        brand: 'Balmoral Hotel',
      },
      {
        id: 'atp/australian_venue_company_au/10',
        kind: 'bar',
        brand: 'The Guildford Hotel',
      },
    ])
  },
)

it('gives up on a full archive response the second time, without reading its body', async () => {
  const cancel = vi.fn()
  const read = vi.fn()
  await expect(
    fetchChains(async (url) => {
      if (url.endsWith('.json'))
        return Response.json({ output_url: 'https://example.org/latest.zip' })
      const full = new Response(new ReadableStream({ cancel }))
      full.arrayBuffer = read
      return full
    }, suburbs),
  ).rejects.toThrow('HTTP 200')
  expect(read).not.toHaveBeenCalled()
  expect(cancel).toHaveBeenCalledTimes(2)
})

it('asks again when a range comes back as the full archive once', async () => {
  const byRange = ranges(archive(true))
  let first = true
  const branches = await fetchChains(async (url, init) => {
    if (url.endsWith('.zip') && first) {
      first = false
      return new Response(new ReadableStream())
    }
    return byRange(url, init)
  }, suburbs)
  expect(branches).toHaveLength(4)
})

it('fills missing hours on a Jamaica Blue 80 m away, keeps existing hours and adds unmatched branches', async () => {
  const [branch] = await fetchChains(ranges(archive(true)), suburbs)
  const cafe: Place = {
    ...suburbs[0],
    lat: -31.9 + 80 / 111195,
    id: 'node/1',
    name: 'The Jamaica-Blue Morley',
    kind: 'cafe',
  }
  expect(withChainHours([cafe], [branch])).toEqual([
    { ...cafe, openingHours: hours },
  ])
  const listed = { ...cafe, id: 'way/2', openingHours: 'Mo 08:00-15:00' }
  expect(withChainHours([listed], [branch])).toEqual([listed])
  const far = { ...cafe, lat: -31.9 + 130 / 111195 }
  expect(withChainHours([far], [branch]).map((place) => place.id)).toEqual([
    far.id,
    'atp/jamaica_blue_au/1',
  ])
})

it('fills a nearby pub’s hours using its venue name even when the operator owns many pubs', async () => {
  const [, , balmoral, guildford] = await fetchChains(
    ranges(archive(true)),
    suburbs,
  )
  const bar: Place = {
    ...suburbs[0],
    lat: -31.9 + 10 / 111195,
    id: 'node/1',
    kind: 'bar',
    name: 'The Balmoral',
  }
  expect(withChainHours([bar], [balmoral])).toEqual([
    { ...bar, openingHours: hours },
  ])
  const other = { ...bar, name: 'Guildford' }
  expect(withChainHours([other], [guildford])).toEqual([
    { ...other, openingHours: hours },
  ])
})

it('requires the full chain brand for cafés even when their shorter names match loosely', async () => {
  const [branch] = await fetchChains(ranges(archive(false)), suburbs)
  const cafe: Place = {
    ...suburbs[0],
    id: 'node/1',
    kind: 'cafe',
    name: 'Jamaica Cafe',
  }
  expect(withChainHours([cafe], [branch])).toMatchObject([
    cafe,
    { id: branch.id },
  ])
})
