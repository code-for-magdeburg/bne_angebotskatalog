import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { AuthConfig, Me } from '../../api/auth'

export interface Session {
  token: string
  /** Epoch milliseconds */
  expiresAt: number
  user: Me
}

export interface AuthState {
  /** null until GET /api/auth/config answered */
  config: AuthConfig | null
  session: Session | null
  /** The session ended by itself (token expired or refused), not through "Abmelden" */
  expired?: boolean
}

const initialState: AuthState = {
  config: null,
  session: null,
}

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setConfig: (state, action: PayloadAction<AuthConfig>) => {
      state.config = action.payload
    },
    loggedIn: (state, action: PayloadAction<Session>) => {
      state.session = action.payload
      delete state.expired
    },
    loggedOut: (state) => {
      state.session = null
      delete state.expired
    },
    sessionExpired: (state) => {
      state.session = null
      state.expired = true
    },
  },
})

export const { setConfig, loggedIn, loggedOut, sessionExpired } = authSlice.actions

export default authSlice.reducer
