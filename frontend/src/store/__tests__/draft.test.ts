import { me } from '../../test/utils';
import { clearDraft, discardDraft, loadDraft, saveDraft } from '../draft';

const ANNA = me({ email: 'anna@example.org' });
const BEN = me({ email: 'ben@example.org' });

beforeEach(() => sessionStorage.clear());

test('a draft is only for its page and its user', () => {
  saveDraft('/offers/new', ANNA, { name: 'Waldtag' });
  expect(loadDraft('/offers/new', ANNA)).toEqual({ name: 'Waldtag' });
  expect(loadDraft('/offers/1/edit', ANNA)).toBeNull();
  expect(loadDraft('/offers/new', BEN)).toBeNull();
  clearDraft();
  expect(loadDraft('/offers/new', ANNA)).toBeNull();
});

test.each([
  ['its form opened again', '/a', ANNA, true],
  ['somebody else opened any form', '/b', BEN, true],
  ['the same user opened another form', '/b', ANNA, false],
])('it is discarded when %s', (_name, path, user, gone) => {
  saveDraft('/a', ANNA, { name: 'Waldtag' });
  discardDraft(path, user);
  expect(sessionStorage.getItem('bne.draft') === null).toBe(gone);
});

test('a user without email and username gets no draft, as nobody could be told apart', () => {
  saveDraft('/a', me({ email: null, username: null }), {});
  expect(sessionStorage.getItem('bne.draft')).toBeNull();
});

test('malformed entries and storage errors are ignored', () => {
  sessionStorage.setItem('bne.draft', '{');
  expect(loadDraft('/a', ANNA)).toBeNull();
  sessionStorage.setItem('bne.draft', JSON.stringify({ path: '/a', user: 'anna@example.org', data: 'text' }));
  expect(loadDraft('/a', ANNA)).toBeNull();
  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  expect(() => saveDraft('/a', ANNA, {})).not.toThrow();
  setItem.mockRestore();
});
