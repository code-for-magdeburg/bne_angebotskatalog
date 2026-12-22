import type { Me } from '../api/auth'

// Form input that outlives an expired session. Like the session it stays in this tab (sessionStorage).
// One entry is enough: a tab shows one form at a time.
const DRAFT_KEY = 'bne.draft'

interface Draft {
  path: string
  user: string
  data: unknown
}

const userKey = (user: Me) => user.email ?? user.username

const readDraft = (): Draft | null => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null
    return typeof stored?.path === 'string' && typeof stored.user === 'string' && typeof stored.data === 'object'
      ? (stored as Draft)
      : null
  } catch {
    return null
  }
}

export const saveDraft = (path: string, user: Me, data: object) => {
  const key = userKey(user)
  if (key === null) return
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ path, user: key, data } satisfies Draft))
  } catch {
    // storage unavailable or full: the input is lost, as without drafts
  }
}

/** The input this user left at `path`; somebody else's is never shown. */
export const loadDraft = <T extends object>(path: string, user: Me): T | null => {
  const draft = readDraft()
  return draft?.path === path && draft.user === userKey(user) ? (draft.data as T | null) : null
}

export const clearDraft = () => {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // storage unavailable: there is no draft
  }
}

/** Forget the draft once its form opened again, or when somebody else logged in. */
export const discardDraft = (path: string, user: Me) => {
  const draft = readDraft()
  if (draft && (draft.path === path || draft.user !== userKey(user))) clearDraft()
}
