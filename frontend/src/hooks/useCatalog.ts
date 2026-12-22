import { useEffect } from 'react';
import { agentsSelector, institutionsSelector, offersSelector, type RootState } from '../store';
import { fetchAgents } from '../store/slices/agentsSlice';
import { fetchInstitutions } from '../store/slices/institutionsSlice';
import type { createListSlice, ListState } from '../store/slices/listSlice';
import { fetchOffers } from '../store/slices/offersSlice';
import { useAppDispatch, useAppSelector } from './redux';

/** A list of the store. The thunk fetches it only if it is missing or too old; an old list shows meanwhile. */
const useList = <T>(
  selector: (state: RootState) => ListState<T>,
  fetchList: ReturnType<typeof createListSlice<T>>['fetchList'],
) => {
  const dispatch = useAppDispatch();
  const list = useAppSelector(selector);
  // Also true when a change made the list outdated while the page is open
  const missing = list.fetchedAt === null && list.requestId === null && list.error === null;

  useEffect(() => {
    dispatch(fetchList());
  }, [dispatch, fetchList, missing]);

  return list;
};

const status = (...lists: ListState<unknown>[]) => {
  const error = lists.find((list) => list.error !== null)?.error ?? null;
  return { error, loading: error === null && lists.some((list) => list.fetchedAt === null) };
};

/** All institutions. */
export const useInstitutions = () => {
  const institutions = useList(institutionsSelector, fetchInstitutions);
  return { institutions: institutions.items, ...status(institutions) };
};

/** All institutions and offers. */
export const useCatalog = () => {
  const institutions = useList(institutionsSelector, fetchInstitutions);
  const offers = useList(offersSelector, fetchOffers);
  return { institutions: institutions.items, offers: offers.items, ...status(institutions, offers) };
};

/** All agents (without phone numbers) and institutions. */
export const useAgents = () => {
  const institutions = useList(institutionsSelector, fetchInstitutions);
  const agents = useList(agentsSelector, fetchAgents);
  return { institutions: institutions.items, agents: agents.items, ...status(agents, institutions) };
};
