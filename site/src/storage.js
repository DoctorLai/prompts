/**
 * localStorage access with every key prefixed by the app name. GitHub Pages serves all of an
 * account's project sites from one origin (e.g. doctorlai.github.io), so they share storage.
 */
export const STORAGE_PREFIX = 'prompts.';

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Reading localStorage throws when the browser blocks storage for this site.
    return null;
  }
}

/**
 * Create a JSON key-value store. Failures (blocked or full storage) never throw: reads return
 * the fallback and writes return false.
 * @param {Storage | null} [backend]
 * @param {string} [prefix]
 */
export function createStorage(backend = browserStorage(), prefix = STORAGE_PREFIX) {
  return {
    /** The full storage key for `name`, e.g. "prompts.theme". */
    key: (name) => `${prefix}${name}`,

    /** Read a saved value, or `fallback` when it is missing or unreadable. */
    get(name, fallback = null) {
      try {
        const raw = backend?.getItem(`${prefix}${name}`);
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },

    /** @returns {boolean} whether the value was saved */
    set(name, value) {
      if (!backend) return false;
      try {
        backend.setItem(`${prefix}${name}`, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}
