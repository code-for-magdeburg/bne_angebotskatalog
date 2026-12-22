import { createAction, createAsyncThunk, createSlice, type Draft } from '@reduxjs/toolkit'
import { errorText } from '../../components/common/errorText'

/** Others change the catalogue too, so a list is fetched again when a page opens it after this time. */
export const MAX_AGE_MS = 5 * 60 * 1000

export interface ListState<T> {
  items: T[]
  /** When `items` arrived (epoch milliseconds); null if never, or if they are outdated. */
  fetchedAt: number | null
  /** The running request; the answer of any other one is dropped. */
  requestId: string | null
  /** German message */
  error: string | null
}

export const isFresh = (fetchedAt: number | null, now = Date.now()) =>
  fetchedAt !== null && fetchedAt <= now && now - fetchedAt < MAX_AGE_MS

/** Somebody saved or deleted something: every list may be outdated (deleting an institution deletes its offers). */
export const catalogChanged = createAction('catalog/changed')

/** A slice that holds one whole list, and the thunk that fetches it. `name` is its key in the store. */
export const createListSlice = <T>(name: string, load: () => Promise<T[]>) => {
  const initialState: ListState<T> = { items: [], fetchedAt: null, requestId: null, error: null }

  const fetchList = createAsyncThunk<T[], void, { rejectValue: string }>(
    `${name}/fetch`,
    async (_arg, { rejectWithValue }) => {
      try {
        return await load()
      } catch (error) {
        return rejectWithValue(errorText(error))
      }
    },
    {
      condition: (_arg, { getState }) => {
        const { fetchedAt, requestId } = (getState() as Record<string, ListState<T>>)[name]
        return requestId === null && !isFresh(fetchedAt)
      },
    },
  )

  const slice = createSlice({
    name,
    initialState,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(fetchList.pending, (state, action) => {
          state.requestId = action.meta.requestId
          state.error = null
        })
        .addCase(fetchList.fulfilled, (state, action) => {
          if (state.requestId !== action.meta.requestId) return
          state.requestId = null
          state.fetchedAt = Date.now()
          state.items = action.payload as Draft<T>[]
        })
        .addCase(fetchList.rejected, (state, action) => {
          if (state.requestId !== action.meta.requestId) return
          state.requestId = null
          state.error = action.payload ?? errorText(action.error)
        })
        .addCase(catalogChanged, (state) => {
          state.requestId = null
          state.fetchedAt = null
        })
    },
  })

  return { fetchList, reducer: slice.reducer }
}
