import { isFresh, type ListState } from './slices/listSlice'

// The lists survive reloads and are shared by new tabs. Only public data may go in here.
const listKey = (name: string) => `bne.${name}`

// Raise it when the API's rows change their shape, so a new frontend never reads rows of the old one
const VERSION = 1

/** The stored list as slice state; undefined if it is missing, malformed or too old. */
export const loadList = <T>(name: string): ListState<T> | undefined => {
  try {
    const stored = JSON.parse(localStorage.getItem(listKey(name)) ?? 'null')
    return stored?.version === VERSION && Array.isArray(stored.items) && isFresh(stored.fetchedAt)
      ? { items: stored.items, fetchedAt: stored.fetchedAt, requestId: null, error: null }
      : undefined
  } catch {
    return undefined
  }
}

export const saveList = (name: string, { items, fetchedAt }: ListState<unknown>) => {
  try {
    if (fetchedAt === null) localStorage.removeItem(listKey(name))
    else localStorage.setItem(listKey(name), JSON.stringify({ version: VERSION, fetchedAt, items }))
  } catch {
    // storage unavailable or full: the list is fetched again after a reload
  }
}
