/** Color themes. "auto" follows the operating system setting. */
export const THEMES = ['auto', 'light', 'dark'];

/** @returns {'auto' | 'light' | 'dark'} */
export const normalizeTheme = (value) => (THEMES.includes(value) ? value : 'auto');

/** The theme the toggle button switches to next: auto → light → dark → auto. */
export const nextTheme = (theme) =>
  THEMES[(THEMES.indexOf(normalizeTheme(theme)) + 1) % THEMES.length];

/**
 * Apply a theme. The CSS reads data-theme; without it, prefers-color-scheme decides.
 * @param {string} theme
 * @param {HTMLElement} [root]
 */
export function applyTheme(theme, root = document.documentElement) {
  const value = normalizeTheme(theme);
  if (value === 'auto') delete root.dataset.theme;
  else root.dataset.theme = value;
}
