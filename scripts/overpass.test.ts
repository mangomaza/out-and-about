import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchFromAny } from './overpass.ts'

const element = { type: 'node', id: 1, lat: 1, lon: 1, tags: { name: 'A' } }

const answers =
  (byUrl: Record<string, Response | Error>) =>
  async (url: string | URL | Request) => {
    const answer = byUrl[String(url)]
    if (answer instanceof Error) throw answer
    return answer
  }

const ok = () => new Response(JSON.stringify({ elements: [element] }))
const busy = () =>
  new Response('busy', { status: 502, statusText: 'Bad Gateway' })

describe('fetchFromAny', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  it('uses the first server when it answers', async () => {
    const asked: string[] = []
    const fetcher = async (url: string | URL | Request) => {
      asked.push(String(url))
      return ok()
    }
    await expect(fetchFromAny('query', ['a', 'b'], fetcher)).resolves.toEqual([
      element,
    ])
    expect(asked).toEqual(['a'])
  })

  it('moves on to the next server when one is down', async () => {
    const fetcher = answers({
      a: new Response('busy', { status: 502, statusText: 'Bad Gateway' }),
      b: ok(),
    })
    await expect(fetchFromAny('query', ['a', 'b'], fetcher)).resolves.toEqual([
      element,
    ])
  })

  it('moves on when a server stops early or never answers', async () => {
    const fetcher = answers({
      a: new Response(JSON.stringify({ elements: [], remark: 'timed out' })),
      b: new Error('The operation was aborted due to timeout'),
      c: ok(),
    })
    await expect(
      fetchFromAny('query', ['a', 'b', 'c'], fetcher),
    ).resolves.toEqual([element])
  })

  it('asks every server once more after a pause when none answer', async () => {
    const asked: string[] = []
    const fetcher = async (url: string | URL | Request) => {
      asked.push(String(url))
      return asked.length > 2 ? ok() : busy()
    }
    const pauses: number[] = []
    const pause = async (ms: number) => {
      pauses.push(ms)
    }
    await expect(
      fetchFromAny('query', ['a', 'b'], fetcher, pause),
    ).resolves.toEqual([element])
    expect(asked).toEqual(['a', 'b', 'a'])
    expect(pauses).toEqual([120_000])
  })

  it("gives up with every server's reason after the second go", async () => {
    let calls = 0
    const fetcher = async (url: string | URL | Request) => {
      calls++
      return String(url) === 'a'
        ? busy()
        : new Response(JSON.stringify({ remark: 'out of memory' }))
    }
    const pauses: number[] = []
    const pause = async (ms: number) => {
      pauses.push(ms)
    }
    await expect(
      fetchFromAny('query', ['a', 'b'], fetcher, pause),
    ).rejects.toThrow(/a: .*502.*\n.*b: .*out of memory/s)
    expect(calls).toBe(4)
    expect(pauses).toEqual([120_000])
  })
})
