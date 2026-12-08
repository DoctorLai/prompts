import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { createFavorites } from '../../site/src/favorites.js';
import { STORAGE_PREFIX, createStorage } from '../../site/src/storage.js';
import { applyTheme, nextTheme, normalizeTheme } from '../../site/src/theme.js';

/** An in-memory stand-in for localStorage. */
function memoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

describe('createStorage', () => {
  it('prefixes every key with the app name and stores JSON', () => {
    const backend = memoryStorage();
    const storage = createStorage(backend);
    assert.equal(STORAGE_PREFIX, 'prompts.');
    assert.equal(storage.set('favorites', ['girl/01']), true);
    assert.deepEqual([...backend.map], [['prompts.favorites', '["girl/01"]']]);
    assert.deepEqual(storage.get('favorites'), ['girl/01']);
    assert.equal(storage.key('theme'), 'prompts.theme');
  });

  it('never throws when storage is blocked, full or corrupt', () => {
    const blocked = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    assert.equal(createStorage(blocked).get('theme', 'auto'), 'auto');
    assert.equal(createStorage(blocked).set('theme', 'dark'), false);
    assert.equal(createStorage(null).set('theme', 'dark'), false);
    assert.equal(createStorage(null).get('theme', 'auto'), 'auto');
    const corrupt = memoryStorage();
    corrupt.setItem('prompts.theme', '{not json');
    assert.equal(createStorage(corrupt).get('theme', 'auto'), 'auto');
  });
});

describe('createFavorites', () => {
  it('toggles favorites and saves them', () => {
    const backend = memoryStorage();
    const favorites = createFavorites(createStorage(backend));
    assert.equal(favorites.toggle('girl/01'), true);
    assert.equal(favorites.toggle('girl/02'), true);
    assert.equal(favorites.toggle('girl/01'), false);
    assert.deepEqual([...favorites.ids()], ['girl/02']);
    assert.equal(backend.getItem('prompts.favorites'), '["girl/02"]');
    assert.equal(favorites.storageKey, 'prompts.favorites');
  });

  it('keeps changes made in other tabs and ignores invalid data', () => {
    const backend = memoryStorage();
    const first = createFavorites(createStorage(backend));
    const second = createFavorites(createStorage(backend));
    first.toggle('a');
    assert.equal(second.has('a'), false);
    second.reload();
    assert.equal(second.has('a'), true);
    second.toggle('b');
    assert.deepEqual([...createFavorites(createStorage(backend)).ids()], ['a', 'b']);

    backend.setItem('prompts.favorites', '{"a": true}');
    assert.equal(createFavorites(createStorage(backend)).ids().size, 0);
    backend.setItem('prompts.favorites', '["a", 3, null]');
    assert.deepEqual([...createFavorites(createStorage(backend)).ids()], ['a']);
  });

  it('keeps working in memory when storage is blocked', () => {
    const favorites = createFavorites(createStorage(null));
    assert.equal(favorites.toggle('a'), true);
    assert.equal(favorites.toggle('b'), true);
    assert.equal(favorites.toggle('a'), false);
    assert.deepEqual([...favorites.ids()], ['b']);
  });

  it('does not lose unsaved favorites when storage is full', () => {
    const backend = memoryStorage();
    backend.setItem('prompts.favorites', '["old"]');
    const favorites = createFavorites(createStorage(backend));
    backend.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    favorites.toggle('a');
    favorites.toggle('b');
    assert.deepEqual([...favorites.ids()], ['old', 'a', 'b']);
    assert.equal(favorites.toggle('a'), false);
    assert.deepEqual([...favorites.ids()], ['old', 'b']);
  });
});

describe('theme', () => {
  it('cycles auto → light → dark and normalizes unknown values', () => {
    assert.deepEqual(['auto', 'light', 'dark', 'neon'].map(nextTheme), [
      'light',
      'dark',
      'auto',
      'light',
    ]);
    assert.equal(normalizeTheme(null), 'auto');
  });

  it('sets data-theme only for an explicit choice', () => {
    const root = { dataset: {} };
    applyTheme('dark', root);
    assert.equal(root.dataset.theme, 'dark');
    applyTheme('auto', root);
    assert.equal('theme' in root.dataset, false);
  });
});
