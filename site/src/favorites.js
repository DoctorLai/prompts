const KEY = 'favorites';

/**
 * Favorite prompts, saved in the browser (never sent anywhere).
 * @param {ReturnType<import('./storage.js').createStorage>} storage
 */
export function createFavorites(storage) {
  const read = () => {
    const saved = storage.get(KEY, []);
    return new Set(Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []);
  };
  let ids = read();
  // False after a failed save (storage blocked or full): the list in memory is then newer than
  // the saved one, so it must not be replaced by what storage returns.
  let saved = true;

  return {
    /** @param {string} id */
    has: (id) => ids.has(id),

    /** A copy of the favorite ids. */
    ids: () => new Set(ids),

    /**
     * Add or remove a prompt. Re-reads storage first so changes made in other tabs survive.
     * @param {string} id
     * @returns {boolean} whether the prompt is now a favorite
     */
    toggle(id) {
      if (saved) ids = read();
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      saved = storage.set(KEY, [...ids]);
      return ids.has(id);
    },

    /** Pick up changes made in another tab. */
    reload() {
      ids = read();
      saved = true;
    },

    /** The storage key, used to recognize changes from other tabs. */
    storageKey: storage.key(KEY),
  };
}
