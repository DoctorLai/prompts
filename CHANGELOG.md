# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions are release dates
(`YYYY.M.D`, see [CONTRIBUTING.md](CONTRIBUTING.md#for-maintainers)).

## [Unreleased]

### Added

- Documentation pages on the site (`docs/`), made from the README, CONTRIBUTING.md and
  ARCHITECTURE.md, and a page with the privacy policy (`privacy/`). The site's footer
  links to both, and the sitemap lists them.
- The [privacy policy](PRIVACY.md) explains advertising cookies and how to opt out of them.
- More for search engines: every prompt page gives its tags as keywords and Open Graph article
  tags, its structured data has a description and the category, the sitemap lists the images of
  each prompt, and the gallery's HTML lists every prompt with a link to its page and gives the 20
  most used tags as its keywords. Browsers without JavaScript show that list instead of the app.

### Changed

- The site's description, for search engines and link previews, is in English and Chinese.
- The README folds the badges about repository activity and languages.

## [2026.12.21] - 2026-12-21

### Added

- A "Page not found" page (`404.html`) with a link back to the gallery. Old links to a prompt
  that moved to another folder, to its page or in the gallery, lead to its new address as long
  as no other prompt has the same name.
- Nested categories: a folder inside a category folder is a sub-category, to any depth (for
  example `content/girl/photo/home/`). The category filter shows the sub-categories of the
  selected category in a row below it (right away when a level has only one category), a
  category includes the prompts of its sub-categories, and the prompt view and the prompt pages
  link every level (Girl › Photography › Home). Each folder can have its own `_category.json`.
- Google Analytics and Google AdSense on the gallery and prompt pages. Each can be disabled
  independently in `site.config.json`. The [privacy policy](PRIVACY.md) describes what they load.
- A page for every prompt (`p/<category>/<name>/`) that works without JavaScript, with link
  previews for chat apps and social networks (a 1200×630 image, the title and the start of the
  prompt) and structured data for search engines. **Share** and **Copy link** hand out its
  address, which opens the same prompt and image in the gallery.
- A link preview for the gallery itself: a collage of the newest prompts.
- **More like this**: prompts that share tags with the open one, in the prompt view and on the
  prompt pages.
- `sitemap.xml` and an Atom feed of the newest prompts (`feed.xml`), written when `url` is set in
  `site.config.json`.
- A web app manifest and icons, so the site can be installed as an app.
- `docs/ARCHITECTURE.md` on how the build and the app work, and screenshots and a table of
  contents in the README.

### Changed

- The prompts in `content/girl/` are sorted into sub-categories: Photography (Home, Office,
  Outdoor and Studio) and Illustration. This changes their addresses: old links still lead to
  the prompts, but favorites saved in browsers and existing comment threads stay with the old
  addresses.
- Every prompt has usage notes, shown above the prompt.
- Tags follow one shared vocabulary: lowercase English tags that describe each prompt's style,
  scene and use replace near-duplicate, generic and inaccurate ones, and the main styles and
  scenes also have Chinese tags, such as 抓拍 (candid), 居家 (home) and 时尚 (fashion).
- Folders inside a category folder are read as sub-categories instead of being ignored with a
  warning. A folder without prompts is reported once, however deep its empty sub-folders go.
- **More like this** prefers prompts from the closest category: the same folder, then the same
  enclosing folders.
- The README screenshots show the current gallery.
- `npm start` and `npm run serve` redirect folder addresses without a final `/`, like GitHub
  Pages, serve `.xml` and `.webmanifest` files with their content types, and answer missing
  addresses with the site's `404.html`.
- `repository` in `site.config.json` must be an `https://` address, like the other links.
- The privacy policy now documents the interface language supplied to Disqus when a comment
  thread loads. This clarifies existing Disqus behavior.

### Fixed

- A prompt opened after scrolling down another one no longer starts scrolled down (often at its
  comments, which then loaded straight away). On phones, the previous and next buttons no
  longer keep the scroll position either.
- Screen readers announce the label of the image strip in the prompt view.
- A search typed just before changing a filter or toggling a favorite is no longer discarded.
- Failed image or page generation leaves the previous build unchanged. Publishing errors
  restore the previous output, and build diagnostics no longer claim that nothing was written.
- Public site addresses without a final `/` keep their sub-path in generated links.
- Prompt metadata rejects impossible calendar dates and malformed source URLs.
- Added dates use the same UTC calendar date in the gallery and on static prompt pages.
- The contribution guide lists `.jpeg` among the supported image formats.
- Home and browser-history navigation discard abandoned search edits instead of reapplying
  them or closing a prompt reached through history.
- Strict builds reject warnings before generation and leave existing output unchanged.
- Literal dollar sequences and template-like text in site titles and descriptions are
  preserved in the generated gallery HTML.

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
