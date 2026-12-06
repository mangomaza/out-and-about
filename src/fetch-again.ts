// The data files get fetched again whenever the app catches up with the time (src/use-now.ts),
// since a home screen app can stay open for days. A refetch that fails, like one with no signal,
// gives back the copy that loaded last time, because yesterday's events beat an error. Only a first
// load that fails has nothing to give back.
export function keepingLastGood<T>(load: () => Promise<T>): () => Promise<T> {
  let lastGood: { file: T } | undefined
  return async () => {
    try {
      const file = await load()
      lastGood = { file }
      return file
    } catch (error) {
      if (lastGood) return lastGood.file
      throw error
    }
  }
}
