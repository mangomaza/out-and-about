import { describe, expect, it } from 'vitest'
import { keepingLastGood } from './fetch-again.ts'

// A fake fetch that answers with each of these in turn, and fails for an Error
function answering(...answers: (string | Error)[]) {
  return async () => {
    const answer = answers.shift()
    if (answer === undefined || answer instanceof Error) {
      throw answer ?? new Error('no more answers')
    }
    return answer
  }
}

describe('keepingLastGood', () => {
  it('gives the file when it loads', async () => {
    const load = keepingLastGood(answering('monday'))
    expect(await load()).toBe('monday')
  })

  it('fails when the first load fails, since there is nothing to keep', async () => {
    const load = keepingLastGood(answering(new Error('offline')))
    await expect(load()).rejects.toThrow('offline')
  })

  it('keeps the file it had when fetching it again fails', async () => {
    const load = keepingLastGood(answering('monday', new Error('offline')))
    await load()
    expect(await load()).toBe('monday')
  })

  it('takes the new file when fetching it again works', async () => {
    const load = keepingLastGood(
      answering('monday', new Error('offline'), 'tuesday'),
    )
    await load()
    await load()
    expect(await load()).toBe('tuesday')
  })

  it('tries again after a first load that failed', async () => {
    const load = keepingLastGood(answering(new Error('offline'), 'monday'))
    await expect(load()).rejects.toThrow()
    expect(await load()).toBe('monday')
  })
})
