import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.mjs'],
    // Some tests build real images with sharp or create git repositories.
    testTimeout: 20_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['scripts/**/*.mjs', 'site/src/**/*.js'],
      exclude: [
        // Interactive watch mode around build() and the static server, which are covered.
        'scripts/dev.mjs',
        // UI wiring that needs the full page; covered end to end by the Playwright suite.
        'site/src/main.js',
        'site/src/gallery.js',
        'site/src/detail.js',
      ],
      // json-summary and json feed the coverage comment on pull requests.
      reporter: ['text', 'html', 'json-summary', 'json'],
      reportOnFailure: true,
      // Keep these literal: the PR comment action reads them from this file as text.
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
