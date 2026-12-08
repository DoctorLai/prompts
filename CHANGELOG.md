# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions are release dates
(`YYYY.M.D`, see [CONTRIBUTING.md](CONTRIBUTING.md#for-maintainers)).

## [Unreleased]

## [2026.12.8] - 2026-12-08

The first release of the gallery website.

### Added

- A static, searchable gallery of the prompts in `content/`: `npm run build` validates the
  content and writes the site to `dist/`, with a JSON index (`data/index.json`), WebP thumbnails
  and display-size images.
- Search with phrases and exclusions, in which Traditional and Simplified Chinese match each
  other; filters by category, language and tags; sorting by relevance, date or title.
- A detail view with an image viewer, one-click copy, metadata and keyboard navigation, and deep
  links for every view.
- Favorites, saved in the browser, with a filter and sync between open tabs.
- A random prompt button (and the `R` key), and sharing through the share sheet or a copied link.
- The interface in 25 languages, including right-to-left layouts for Arabic, Persian and Hebrew,
  picked from the browser's languages and remembered.
- Light, dark and automatic themes, with yellow links in dark mode.
- The version (build date and commit) in the footer.
- Buy Me a Coffee links in the header, the prompt view and the footer (`buyMeACoffee` in
  `site.config.json`), and a Sponsor button on GitHub (`.github/FUNDING.yml`).
- Comments with Disqus under every prompt (`disqus` and `url` in `site.config.json`): the thread
  loads when it scrolls into view and follows the interface language and theme, the cards show
  comment counts, and links from Disqus (`#!/prompt/…`) open the prompt.
- The contribution check for pull requests (`npm run check:contribution`) and JSON schemas for
  the metadata files.
- Unit tests with Vitest and 80% coverage thresholds, a coverage report comment on pull
  requests, and browser tests with Playwright on desktop and mobile.
- Workflows for CI, coverage comments, deployment to GitHub Pages and README badges, and
  Dependabot updates.
- README, contributing guide, code of conduct, security, support and privacy policies, and issue
  and pull request templates.

### Changed

- Prompts and images moved from `girl/` to `content/girl/`, and each prompt got a metadata file
  with its title, tags and notes.
