import { useEffect } from 'react';
import { institutionsSelector, offersSelector } from '../store';
import { fetchInstitutions } from '../store/slices/institutionsSlice';
import { fetchOffers } from '../store/slices/offersSlice';
import { useAppDispatch, useAppSelector } from './redux';

/** All institutions and offers, fetched when the page opens. A refetch keeps the lists it already has. */
export const useCatalog = () => {
  const dispatch = useAppDispatch();
  const institutions = useAppSelector(institutionsSelector);
  const offers = useAppSelector(offersSelector);

  useEffect(() => {
    dispatch(fetchInstitutions());
    dispatch(fetchOffers());
  }, [dispatch]);

  const error = institutions.error ?? offers.error;
  return {
    institutions: institutions.items,
    offers: offers.items,
    error,
    loading: !error && (!institutions.loaded || !offers.loaded),
  };
};
