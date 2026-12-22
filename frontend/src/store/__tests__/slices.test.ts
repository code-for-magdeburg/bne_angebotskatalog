import { makeStore, type AppStore } from '..';
import { fetchAgents } from '../slices/agentsSlice';
import { fetchInstitutions } from '../slices/institutionsSlice';
import { catalogChanged, MAX_AGE_MS } from '../slices/listSlice';
import { fetchOffers } from '../slices/offersSlice';
import { getAgents } from '../../api/agents';
import { getInstitutions } from '../../api/institutions';
import { getOffers } from '../../api/offers';
import { ApiError } from '../../api/request';
import { agent, institution, offer, uuid } from '../../test/utils';

jest.mock('../../api/agents');
jest.mock('../../api/institutions');
jest.mock('../../api/offers');

const NOW = 1_800_000_000_000;

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});

afterAll(() => jest.restoreAllMocks());

test('a new store starts empty', () => {
  const empty = { items: [], fetchedAt: null, requestId: null, error: null };
  expect(makeStore().getState()).toEqual({
    auth: { config: null, session: null },
    institutions: empty,
    offers: empty,
    agents: empty,
  });
});

describe.each([
  {
    name: 'institutions' as const,
    run: (store: AppStore) => store.dispatch(fetchInstitutions()),
    api: jest.mocked(getInstitutions) as jest.Mock,
    items: [institution(), institution({ id: uuid(2) })],
  },
  {
    name: 'offers' as const,
    run: (store: AppStore) => store.dispatch(fetchOffers()),
    api: jest.mocked(getOffers) as jest.Mock,
    items: [offer()],
  },
  {
    name: 'agents' as const,
    run: (store: AppStore) => store.dispatch(fetchAgents()),
    api: jest.mocked(getAgents) as jest.Mock,
    items: [agent()],
  },
])('$name slice', ({ name, run, api, items }) => {
  test('is loading while the request runs', () => {
    api.mockReturnValue(new Promise(() => {}));
    const store = makeStore({ [name]: { items: [], fetchedAt: null, requestId: null, error: 'old error' } });
    run(store);
    expect(store.getState()[name]).toEqual({ items: [], fetchedAt: null, requestId: expect.any(String), error: null });
  });

  test('stores the fetched items', async () => {
    api.mockResolvedValue(items);
    const store = makeStore();
    await run(store);
    expect(store.getState()[name]).toEqual({ items, fetchedAt: NOW, requestId: null, error: null });
  });

  test('keeps the old items and stores a German message on failure', async () => {
    api.mockRejectedValue(new ApiError(500, 'Internal Server Error', 'Internal server error'));
    const store = makeStore({ [name]: { items, fetchedAt: 0, requestId: null, error: null } });
    await run(store);
    expect(store.getState()[name]).toEqual({
      items,
      fetchedAt: 0,
      requestId: null,
      error: 'Der Server hat einen Fehler gemeldet. Bitte später noch einmal versuchen.',
    });
  });

  test('an unreachable server has a German message too', async () => {
    api.mockRejectedValue(new TypeError('Failed to fetch'));
    const store = makeStore();
    await run(store);
    expect(store.getState()[name].error).toBe('Der Server ist nicht erreichbar. Bitte später noch einmal versuchen.');
  });

  test.each([
    ['a moment ago', NOW - 1, 0],
    ['just within the maximum age', NOW - MAX_AGE_MS + 1, 0],
    ['too long ago', NOW - MAX_AGE_MS, 1],
    ['in the future (the clock was changed)', NOW + 1, 1],
  ])('a list fetched %s', async (_name, fetchedAt, calls) => {
    api.mockResolvedValue([]);
    await run(makeStore({ [name]: { items, fetchedAt, requestId: null, error: null } }));
    expect(api).toHaveBeenCalledTimes(calls);
  });

  test('a second fetch does not start while one runs', async () => {
    api.mockResolvedValue(items);
    const store = makeStore();
    await Promise.all([run(store), run(store)]);
    expect(api).toHaveBeenCalledTimes(1);
  });

  test('after a change the list is fetched again, and an answer from before is dropped', async () => {
    let answerOld: (rows: unknown[]) => void = () => {};
    api.mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve))).mockResolvedValueOnce(items);
    const store = makeStore();
    const old = run(store);

    store.dispatch(catalogChanged());
    await run(store);
    answerOld([]);
    await old;

    expect(store.getState()[name]).toEqual({ items, fetchedAt: NOW, requestId: null, error: null });
  });
});

test('the agents are fetched without a token, so without phone numbers', async () => {
  jest.mocked(getAgents).mockResolvedValue([]);
  await makeStore().dispatch(fetchAgents());
  expect(getAgents).toHaveBeenCalledWith();
});
