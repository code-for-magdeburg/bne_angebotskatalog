import { getInstitutions } from '../../api/institutions'
import { createListSlice } from './listSlice'

export const { fetchList: fetchInstitutions, reducer: institutionsReducer } = createListSlice('institutions', () =>
  getInstitutions(),
)
