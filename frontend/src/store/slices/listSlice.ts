import { createAsyncThunk, createSlice, type Draft } from '@reduxjs/toolkit'
import { errorText } from '../../components/common/errorText'

interface ListState<T> {
  items: T[]
  /** The list arrived at least once; until then `items` is empty but not known to be. */
  loaded: boolean
  loading: boolean
  /** German message */
  error: string | null
}

/** A slice that holds one whole list, and the thunk that fetches it. */
export const createListSlice = <T>(name: string, load: () => Promise<T[]>) => {
  const initialState: ListState<T> = { items: [], loaded: false, loading: false, error: null }

  const fetchList = createAsyncThunk<T[], void, { rejectValue: string }>(
    `${name}/fetch`,
    async (_arg, { rejectWithValue }) => {
      try {
        return await load()
      } catch (error) {
        return rejectWithValue(errorText(error))
      }
    },
  )

  const slice = createSlice({
    name,
    initialState,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(fetchList.pending, (state) => {
          state.loading = true
          state.error = null
        })
        .addCase(fetchList.fulfilled, (state, action) => {
          state.loading = false
          state.loaded = true
          state.items = action.payload as Draft<T>[]
        })
        .addCase(fetchList.rejected, (state, action) => {
          state.loading = false
          state.error = action.payload ?? errorText(action.error)
        })
    },
  })

  return { fetchList, reducer: slice.reducer }
}
