import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore } from '../js/storage.mjs';

const first = { bookId: 'fanfic', chapterId: 'ch-002', pageId: 'p025' };
const second = { bookId: 'fanfic', chapterId: 'ch-002', pageId: 'p026' };
const anotherBook = { ...first, bookId: 'demo' };

function memoryStorage() {
  const data = new Map();
  return {
    setItem: (key, value) => data.set(key, value),
    getItem: key => data.get(key) ?? null,
    removeItem: key => data.delete(key)
  };
}

test('favoritos persistem por obra, capítulo e página e podem ser removidos sem mexer no progresso', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  store.saveProgress({ ...first, blockId: 'b105', level: 'literal' });
  store.setPageFavorite(first, true);
  store.setPageFavorite(second, true);
  store.setPageFavorite(anotherBook, true);
  store.setPageFavorite(first, true);

  const reopened = createStore(storage);
  assert.deepEqual(reopened.getPageFavorites(), [anotherBook, second, first]);
  assert.equal(reopened.isPageFavorite(first), true);
  reopened.setPageFavorite(first, false);
  assert.equal(store.isPageFavorite(first), false);
  assert.deepEqual(store.getPageFavorites(), [anotherBook, second]);
  assert.equal(store.getLastProgress().pageId, 'p025');
  assert.equal(store.getLastProgress().blockId, 'b105');
});

test('favoritos ignoram registros incompletos, duplicados ou corrompidos', () => {
  const storage = memoryStorage();
  const key = 'ouaw:v1:page-favorites';
  storage.setItem(key, '{');
  const store = createStore(storage);
  assert.deepEqual(store.getPageFavorites(), []);
  storage.setItem(key, JSON.stringify([null, first, first, { ...first, pageId: 'fora' }, {}]));
  assert.deepEqual(store.getPageFavorites(), [first]);
  assert.equal(store.setPageFavorite({ ...first, bookId: '../outro' }, true), false);
  assert.deepEqual(store.getPageFavorites(), [first]);
});

test('favoritos operam na sessão quando o navegador recusa gravar', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  assert.equal(store.setPageFavorite(first, true), true);
  storage.setItem = () => { throw new Error('Cota esgotada'); };
  assert.equal(store.setPageFavorite(second, true), false);
  assert.deepEqual(store.getPageFavorites(), [second, first]);
  assert.equal(store.setPageFavorite(first, false), false);
  assert.deepEqual(store.getPageFavorites(), [second]);
});
