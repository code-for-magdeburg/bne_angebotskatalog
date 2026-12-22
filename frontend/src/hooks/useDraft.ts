import { useEffect, useRef, useState } from 'react';
import { useStore } from 'react-redux';
import { useLocation } from 'react-router-dom';
import type { Me } from '../api/auth';
import type { RootState } from '../store';
import { discardDraft, loadDraft, saveDraft } from '../store/draft';

/** The input this user had in the form on this page when their session expired, or null. */
export const useDraft = <T extends object>(user: Me): T | null => {
  const { pathname } = useLocation();
  const [draft] = useState(() => loadDraft<T>(pathname, user));
  useEffect(() => discardDraft(pathname, user), [pathname, user]);
  return draft;
};

/**
 * Keep the form's changed `data` if the session expires: `RequireAuth` then unmounts the form.
 * Leaving the page or "Abmelden" drops it. `restored`: the form started from a draft, so it counts as changed.
 */
export const useKeepDraft = (user: Me, data: object, restored: boolean) => {
  const { pathname } = useLocation();
  const store = useStore<RootState>();
  const [initial] = useState(() => JSON.stringify(data));
  const latest = useRef(data);

  useEffect(() => {
    latest.current = data;
  });

  useEffect(
    () => () => {
      if (!store.getState().auth.expired) return;
      if (restored || JSON.stringify(latest.current) !== initial) saveDraft(pathname, user, latest.current);
    },
    [store, pathname, user, restored, initial],
  );
};
