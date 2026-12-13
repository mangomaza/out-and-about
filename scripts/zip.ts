import { inflateRawSync } from 'node:zlib'
import type { Fetcher } from './events.ts'

interface Member {
  name: string
  method: number
  size: number
  offset: number
}

type ReadRange = (start: number, length: number) => Promise<Buffer>

const MAX_32 = 0xffffffff

// Zip64's extra field has just the values too large for the directory entry,
// in order: uncompressed size, compressed size, local header offset.
function memberAt(entry: Buffer, name: string, extra: Buffer): Member {
  const method = entry.readUInt16LE(10)
  let size = entry.readUInt32LE(20)
  let offset = entry.readUInt32LE(42)
  if (size === MAX_32 || offset === MAX_32) {
    let field = 0
    while (extra.readUInt16LE(field) !== 1)
      field += 4 + extra.readUInt16LE(field + 2)
    let index = field + 4
    if (entry.readUInt32LE(24) === MAX_32) index += 8
    if (size === MAX_32) {
      size = Number(extra.readBigUInt64LE(index))
      index += 8
    }
    if (offset === MAX_32) offset = Number(extra.readBigUInt64LE(index))
  }
  return { name, method, size, offset }
}

function membersIn(directory: Buffer, wanted: Set<string>): Member[] {
  const members: Member[] = []
  for (let offset = 0; offset < directory.length;) {
    const entry = directory.subarray(offset)
    if (entry.readUInt32LE(0) !== 0x02014b50)
      throw new Error('Invalid zip directory')
    const nameEnd = 46 + entry.readUInt16LE(28)
    const extraEnd = nameEnd + entry.readUInt16LE(30)
    const name = entry.toString('utf8', 46, nameEnd)
    if (wanted.has(name))
      members.push(memberAt(entry, name, entry.subarray(nameEnd, extraEnd)))
    offset += extraEnd + entry.readUInt16LE(32)
  }
  return members
}

async function directoryOf(tail: Buffer, read: ReadRange) {
  const end = tail.lastIndexOf(Buffer.from('PK\x05\x06'))
  if (end < 0 || end + 22 + tail.readUInt16LE(end + 20) !== tail.length)
    throw new Error('Missing zip end record')
  const locator = end - 20
  if (locator >= 0 && tail.readUInt32LE(locator) === 0x07064b50) {
    const record = await read(Number(tail.readBigUInt64LE(locator + 8)), 56)
    if (record.readUInt32LE(0) !== 0x06064b50)
      throw new Error('Invalid Zip64 end record')
    return read(
      Number(record.readBigUInt64LE(48)),
      Number(record.readBigUInt64LE(40)),
    )
  }
  return read(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12))
}

// The local header can have different extra fields from the directory.
// Only the directory reliably has the sizes when a writer streams the data.
async function readMember({ method, offset, size }: Member, read: ReadRange) {
  const header = await read(offset, 30)
  if (header.readUInt32LE(0) !== 0x04034b50)
    throw new Error('Invalid zip member')
  const start = offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28)
  const data = await read(start, size)
  if (method === 0) return data
  if (method === 8) return inflateRawSync(data)
  throw new Error('Unknown zip compression ' + method)
}

export async function* zipMembers(
  url: string,
  wanted: Set<string>,
  fetcher: Fetcher,
  signal: AbortSignal,
) {
  // On 13 Dec Cloudflare answered one range with a 200 and the next run was fine, so a range
  // gets a second go
  async function range(bytes: string) {
    for (let go = 1; ; go++) {
      const response = await fetcher(url, {
        headers: { Range: 'bytes=' + bytes, 'Accept-Encoding': 'identity' },
        signal,
      })
      if (response.status === 206)
        return Buffer.from(await response.arrayBuffer())
      // A server ignoring Range would otherwise send us several gigabytes.
      await response.body?.cancel()
      if (go === 2)
        throw new Error('Zip range returned HTTP ' + response.status)
    }
  }
  const read: ReadRange = async (start, length) => {
    const data = await range(start + '-' + (start + length - 1))
    if (data.length !== length) throw new Error('Short zip range')
    return data
  }
  // Maximum comment, end record and optional Zip64 locator.
  const tail = await range('-' + (65535 + 22 + 20))
  const directory = await directoryOf(tail, read)
  for (const member of membersIn(directory, wanted)) {
    yield { name: member.name, data: await readMember(member, read) }
  }
}
