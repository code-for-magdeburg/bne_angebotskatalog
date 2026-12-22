import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { getAgent, getAgents } from '../../api/agents';
import { getAuthConfig } from '../../api/auth';
import { getInstitution, getInstitutions, updateInstitution } from '../../api/institutions';
import { getOffer, getOffers } from '../../api/offers';
import { loggedIn, loggedOut, sessionExpired } from '../../store/slices/authSlice';
import { agent, authConfig, currentLocation, institution, me, offer, renderRoutes, session, uuid } from '../../test/utils';
import { AgentEditPage } from '../AgentFormPage';
import { InstitutionEditPage } from '../InstitutionFormPage';
import { OfferEditPage } from '../OfferFormPage';

jest.mock('../../api/auth');
jest.mock('../../api/agents');
jest.mock('../../api/institutions');
jest.mock('../../api/offers');

const USER = me();
const RESTORED = /Ihre Eingaben von vor der Anmeldung sind wieder da/;
const INSTITUTION = `/institutions/${uuid(1)}/edit`;
const ROUTES: Record<string, ReactElement> = {
  '/institutions/:id/edit': <InstitutionEditPage />,
  '/offers/:id/edit': <OfferEditPage />,
  '/agents/:id/edit': <AgentEditPage />,
};

beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.clear();
  jest.mocked(getAuthConfig).mockResolvedValue(authConfig());
  jest.mocked(getInstitution).mockResolvedValue(institution());
  jest.mocked(getInstitutions).mockResolvedValue([institution()]);
  jest.mocked(getOffer).mockResolvedValue(offer());
  jest.mocked(getOffers).mockResolvedValue([]);
  jest.mocked(getAgent).mockResolvedValue(agent());
  jest.mocked(getAgents).mockResolvedValue([]);
});

const open = async (route: string) => {
  const result = renderRoutes(ROUTES, route, USER);
  await result.authLoaded();
  return { ...result, dispatch: (action: Parameters<typeof result.store.dispatch>[0]) => act(() => void result.store.dispatch(action)) };
};
const find = (name: string) => screen.findByRole('textbox', { name });
const type = async (name: string, value: string) => fireEvent.change(await find(name), { target: { value } });

test.each([
  ['institution', INSTITUTION, 'Name', 'Straße und Hausnummer'],
  ['offer', `/offers/${uuid(1)}/edit`, 'Name', 'Adresse'],
  ['agent', `/agents/${uuid(1)}/edit`, 'Vorname', 'Adresse'],
])('the %s form gets its input back after the session expired, even twice', async (_name, route, first, second) => {
  const { dispatch } = await open(route);
  await type(first, 'Neuer Text');
  await type(second, 'https://neu.example.org');

  for (let round = 0; round < 2; round += 1) {
    dispatch(sessionExpired());
    expect(screen.queryByRole('textbox', { name: first })).not.toBeInTheDocument();
    dispatch(loggedIn(session({ user: USER })));

    expect(await find(first)).toHaveValue('Neuer Text');
    expect(await find(second)).toHaveValue('https://neu.example.org');
    expect(screen.getByText(RESTORED)).toBeInTheDocument();
    expect(sessionStorage.getItem('bne.draft')).toBeNull();
  }
});

test.each([
  ['nothing was changed', false, sessionExpired(), USER],
  ['the user logged out', true, loggedOut(), USER],
  ['somebody else logs in', true, sessionExpired(), me({ email: 'ben@example.org' })],
])('the form starts from the saved data when %s', async (_name, change, end, next) => {
  const { dispatch } = await open(INSTITUTION);
  await find('Name');
  if (change) await type('Name', 'Neuer Text');

  dispatch(end);
  dispatch(loggedIn(session({ user: next })));

  expect(await find('Name')).toHaveValue('Umweltverein');
  expect(screen.queryByText(RESTORED)).not.toBeInTheDocument();
  expect(sessionStorage.getItem('bne.draft')).toBeNull();
});

test('input that was saved while the session expired is no draft', async () => {
  let finish = () => {};
  jest.mocked(updateInstitution).mockReturnValue(new Promise((resolve) => (finish = () => resolve(institution()))));
  const { dispatch } = await open(INSTITUTION);
  await type('Name', 'Neuer Text');
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
  dispatch(sessionExpired());
  expect(sessionStorage.getItem('bne.draft')).not.toBeNull();

  await act(async () => finish());

  await waitFor(() => expect(currentLocation()).toBe(`/institutions/${uuid(1)}`));
  expect(sessionStorage.getItem('bne.draft')).toBeNull();
});
