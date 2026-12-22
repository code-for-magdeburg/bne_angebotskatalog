import { getAgents } from '../../api/agents'
import { createListSlice } from './listSlice'

// Without the token, so without phone numbers: the list ends up in localStorage
export const { fetchList: fetchAgents, reducer: agentsReducer } = createListSlice('agents', () => getAgents())
