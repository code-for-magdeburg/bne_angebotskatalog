import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { subscribeApi } from '../api/request'
import { loadList, saveList } from './localStorage'
import { agentsReducer } from './slices/agentsSlice'
import authReducer, { sessionExpired } from './slices/authSlice'
import { institutionsReducer } from './slices/institutionsSlice'
import { catalogChanged } from './slices/listSlice'
import { offersReducer } from './slices/offersSlice'
import { loadSession, saveSession } from './sessionStorage'

const rootReducer = combineReducers({
  auth: authReducer,
  institutions: institutionsReducer,
  offers: offersReducer,
  agents: agentsReducer,
})

export type RootState = ReturnType<typeof rootReducer>

/** A new store; tests use it to start from a given state. */
export const makeStore = (preloadedState?: Partial<RootState>) =>
  configureStore({ reducer: rootReducer, preloadedState })

export const store = makeStore({
  auth: { config: null, session: loadSession() },
  institutions: loadList('institutions'),
  offers: loadList('offers'),
  agents: loadList('agents'),
})

let saved = store.getState()
store.subscribe(() => {
  const state = store.getState()
  if (state.auth.session !== saved.auth.session) saveSession(state.auth.session)
  for (const name of ['institutions', 'offers', 'agents'] as const) {
    if (state[name].fetchedAt !== saved[name].fetchedAt) saveList(name, state[name])
  }
  saved = state
})

subscribeApi({
  onUnauthorized: (authToken) => {
    // Not for the token of an older session, whose answer came late
    if (store.getState().auth.session?.token === authToken) store.dispatch(sessionExpired())
  },
  onWrite: () => store.dispatch(catalogChanged()),
})

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']

export const authSelector = (state: RootState) => state.auth
export const institutionsSelector = (state: RootState) => state.institutions
export const offersSelector = (state: RootState) => state.offers
export const agentsSelector = (state: RootState) => state.agents
