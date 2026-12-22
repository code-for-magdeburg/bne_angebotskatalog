import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '../AuthContext';
import { browser } from '../loginFlow';
import { getAuthConfig } from '../../../api/auth';
import { makeStore } from '../../../store';
import { saveDraft } from '../../../store/draft';
import { authConfig, me, session } from '../../../test/utils';

jest.mock('../../../api/auth');

const getAuthConfigMock = jest.mocked(getAuthConfig);

const Buttons = () => {
  const { login, logout } = useAuth();
  return (
    <>
      <button onClick={() => void login()}>login</button>
      <button onClick={logout}>logout</button>
    </>
  );
};

const renderProvider = (preloaded = {}, route = '/offers') => {
  const store = makeStore({ auth: { config: null, session: null, ...preloaded } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<p>start</p>} />
            <Route path="*" element={<Buttons />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </Provider>,
  );
  return store;
};

beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.clear();
});

afterEach(() => jest.useRealTimers());

test('loads the login config', async () => {
  getAuthConfigMock.mockResolvedValue(authConfig());
  const store = renderProvider();
  await waitFor(() => expect(store.getState().auth.config).toEqual(authConfig()));
});

test('an unreachable config endpoint disables the login', async () => {
  getAuthConfigMock.mockRejectedValue(new Error('down'));
  const store = renderProvider();
  await waitFor(() => expect(store.getState().auth.config?.enabled).toBe(false));
});

test.each([
  ['/offers', '/offers'],
  ['/offers?search=Wald&type=kino', '/offers?search=Wald&type=kino'],
  ['/callback?error=access_denied', '/'],
])('login on %s redirects to Authentik and returns to %s', async (route, returnTo) => {
  getAuthConfigMock.mockResolvedValue(authConfig());
  const assign = jest.spyOn(browser, 'assign').mockImplementation(() => {});
  const store = renderProvider({}, route);
  await waitFor(() => expect(store.getState().auth.config).not.toBeNull());

  fireEvent.click(screen.getByText('login'));

  await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  expect(assign.mock.calls[0][0]).toMatch(/^https:\/\/auth\.example\.org\/application\/o\/authorize\/\?/);
  expect(JSON.parse(sessionStorage.getItem('bne.login')!).returnTo).toBe(returnTo);
});

test('login does nothing before the config is loaded', async () => {
  getAuthConfigMock.mockReturnValue(new Promise(() => {}));
  const assign = jest.spyOn(browser, 'assign').mockImplementation(() => {});
  renderProvider();

  fireEvent.click(screen.getByText('login'));

  expect(assign).not.toHaveBeenCalled();
});

test.each([
  ['ends the Authentik session too', authConfig(), [[authConfig().logout_url]]],
  ['stays in the app without an end-session URL', authConfig({ logout_url: null }), []],
])('logout clears the session and goes to the start page; it %s', async (_name, config, redirects) => {
  getAuthConfigMock.mockResolvedValue(config);
  const assign = jest.spyOn(browser, 'assign').mockImplementation(() => {});
  saveDraft('/offers', me(), { name: 'x' });
  const store = renderProvider({ session: session() });
  await waitFor(() => expect(store.getState().auth.config).not.toBeNull());

  fireEvent.click(screen.getByText('logout'));

  expect(store.getState().auth.session).toBeNull();
  expect(store.getState().auth.expired).toBeUndefined();
  expect(screen.getByText('start')).toBeInTheDocument();
  expect(assign.mock.calls).toEqual(redirects);
  expect(sessionStorage.getItem('bne.draft')).toBeNull();
});

test('an already expired session is dropped at once', async () => {
  getAuthConfigMock.mockResolvedValue(authConfig());
  const store = renderProvider({ session: session({ expiresAt: Date.now() - 1 }) });
  await waitFor(() => expect(store.getState().auth.session).toBeNull());
});

test('the session ends when the token expires', async () => {
  jest.useFakeTimers();
  getAuthConfigMock.mockResolvedValue(authConfig());
  const store = renderProvider({ session: session({ expiresAt: Date.now() + 5000 }) });
  // flush the config request without advancing the fake clock (waitFor would)
  await act(async () => {});
  expect(store.getState().auth.config).not.toBeNull();

  act(() => jest.advanceTimersByTime(4999));
  expect(store.getState().auth.session).not.toBeNull();

  act(() => jest.advanceTimersByTime(1));
  expect(store.getState().auth.session).toBeNull();
  expect(store.getState().auth.expired).toBe(true);
});

test('useAuth outside the provider throws', () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<Buttons />)).toThrow('useAuth must be used within an AuthProvider');
  error.mockRestore();
});
