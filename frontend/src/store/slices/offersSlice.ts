import { getOffers } from '../../api/offers'
import { createListSlice } from './listSlice'

export const { fetchList: fetchOffers, reducer: offersReducer } = createListSlice('offers', () => getOffers())
