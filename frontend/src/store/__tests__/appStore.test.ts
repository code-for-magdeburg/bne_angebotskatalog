import { makeStore, store } from '..';
import { request } from '../../api/request';
import { institution, jsonResponse, mockFetch, session } from '../../test/utils';
import { loadList, saveList } from '../localStorage';
import { loggedIn } from '../slices/authSlice';
import { fetchInstitutions } from '../slices/institutionsSlice';
import { catalogChanged, MAX_AGE_MS } from '../slices/listSlice';

const fetchMock = mockFetch();
const KEY = 'bne.institutions';

beforeEach(() => {
  fetchMock.mockReset();
  store.dispatch(catalogChanged());
  localStorage.clear();
  sessionStorage.clear();
});

describe('a 401', () => {
  beforeEach(() => {
    store.dispatch(loggedIn(session({ token: 'current' })));
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Invalid token' }));
  });

  test('for the current token ends the session', async () => {
    await expect(request('/offers/1', { method: 'DELETE' }, 'current')).rejects.toThrow('Invalid token');
    expect(store.getState().auth).toMatchObject({ session: null, expired: true });
    expect(sessionStorage.getItem('bne.session')).toBeNull();
  });

  test.each([['of an older session', 'old'], ['without a token', undefined]])('%s leaves it alone', async (_name, token) => {
    await expect(request('/offers/1', { method: 'DELETE' }, token)).rejects.toThrow('Invalid token');
    expect(store.getState().auth.session?.token).toBe('current');
  });
});

describe('the stored lists', () => {
  const load = async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [institution()]));
    await store.dispatch(fetchInstitutions());
  };

  test('a fetched list is in localStorage', async () => {
    await load();
    expect(loadList('institutions')?.items).toEqual([institution()]);
  });

  test.each([
    ['a write', { method: 'PUT' }, 'tok', 200, null],
    ['a failed write', { method: 'PUT' }, 'tok', 400, expect.any(String)],
    ['a read', undefined, 'tok', 200, expect.any(String)],
    ['the search, a POST without token', { method: 'POST' }, undefined, 200, expect.any(String)],
  ])('after %s', async (_name, init, token, status, stored) => {
    await load();
    fetchMock.mockResolvedValue(jsonResponse(status, {}));
    await request('/x', init, token).catch(() => {});
    expect(localStorage.getItem(KEY)).toEqual(stored);
  });

  test.each([
    ['missing', null],
    ['not JSON', '{'],
    ['of another version', JSON.stringify({ version: 0, fetchedAt: Date.now(), items: [] })],
    ['without items', JSON.stringify({ version: 1, fetchedAt: Date.now() })],
    ['without a time', JSON.stringify({ version: 1, fetchedAt: null, items: [] })],
    ['too old', JSON.stringify({ version: 1, fetchedAt: Date.now() - MAX_AGE_MS, items: [] })],
  ])('an entry that is %s is ignored', (_name, stored) => {
    if (stored !== null) localStorage.setItem(KEY, stored);
    expect(loadList('institutions')).toBeUndefined();
    expect(makeStore({ institutions: loadList('institutions') }).getState().institutions.fetchedAt).toBeNull();
  });

  test('storage errors are swallowed', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveList('offers', { items: [], fetchedAt: 1, requestId: null, error: null })).not.toThrow();
    setItem.mockRestore();
  });
});
