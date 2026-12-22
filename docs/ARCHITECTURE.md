# Architecture

How the build turns `content/` into the static site, and how the web app works. To use the
gallery or add prompts, see the [README](../README.md) and [CONTRIBUTING.md](../CONTRIBUTING.md).

- [Repository layout](#repository-layout)
- [The build](#the-build)
- [What dist/ contains](#what-dist-contains)
- [The index](#the-index)
- [The web app](#the-web-app)
- [Prompt pages and shared links](#prompt-pages-and-shared-links)
- [Tests](#tests)

## Repository layout

```text
content/                   Prompts and images: the source of truth
  girl/                    One folder per category; folders inside it are sub-categories
    photo/studio/          …nested as deep as needed (the category girl/photo/studio)
      01.txt               Prompt text
      01.png               Its image(s)
      01.json              Optional metadata (title, tags, notes, …)
site/                      The web app: plain HTML, CSS and ES modules (no framework)
  index.html               The page, with placeholders the build fills in
  src/                     Scripts and styles
  lang/                    Interface translations, one JSON file per language
  favicon.svg              The icon, also rendered into the app icons
scripts/                   build.mjs (content → dist/), serve.mjs, dev.mjs, badges.mjs and
  lib/                     check-contribution.mjs; the code they share
schema/                    JSON Schemas for the metadata files
tests/unit/                Unit, build and translation tests (Vitest)
tests/e2e/                 Browser tests (Playwright)
docs/                      This document and the README screenshots (also published, see below)
site.config.json           Site settings: title, address, links, comments, analytics and ads
.github/workflows/         CI, coverage comments, deployment and badges
```

`dist/` (the built site), `.cache/` (generated images), `.prompts-build-*/` (staged builds) and
`coverage/` are created by the build and the tests, and ignored by git.

## The build

`npm run build` ([`scripts/build.mjs`](../scripts/build.mjs), which calls
[`scripts/lib/build.mjs`](../scripts/lib/build.mjs)) turns `content/` into a static site in
`dist/`:

1. **Scan and validate** ([`content.mjs`](../scripts/lib/content.mjs),
   [`metadata.mjs`](../scripts/lib/metadata.mjs)). Walk the category folders and the folders
   nested in them, pair the images with the prompts of each folder, and check the metadata and
   `site.config.json`. Errors (such as invalid JSON or an unknown field) stop the
   build before anything is written; warnings (such as a prompt without images yet) are reported
   but do not. Inside GitHub Actions both also become annotations on the files.
2. **Describe.** Detect each prompt's language and aspect ratio, and read its "added" date from
   git history ([`git.mjs`](../scripts/lib/git.mjs)).
3. **Optimize images** ([`images.mjs`](../scripts/lib/images.mjs)) with
   [sharp](https://sharp.pixelplumbing.com/): 600×800 WebP thumbnails cropped around the most
   interesting region, and display images of at most 1600 px. Generated files are cached in
   `.cache/media/` under names derived from the image's content and the settings, so rebuilds
   are fast and a changed image or setting is never served stale.
4. **Write the index** `dist/data/index.json`, the single file the web app loads, and copy the app
   into `dist/`. Its scripts and styles go into a folder named after a hash of their content, so
   browsers never mix old and new files. The gallery page also lists every prompt, with a link to
   its page, in a `<noscript>` element for browsers and search engines that do not run JavaScript.
5. **Write the pages** ([`pages.mjs`](../scripts/lib/pages.mjs)): a static page for every prompt
   with its link-preview image (see [below](#prompt-pages-and-shared-links)), the gallery's link
   preview (a collage of the five newest prompts) and keywords (the 20 most used tags),
   `sitemap.xml`, the Atom feed `feed.xml`, `404.html`, and the web app manifest with icons
   rendered from `site/favicon.svg`. The sitemap, the feed and the absolute addresses in link
   previews need the site's address (`url` in `site.config.json`) and are left out without it.
   The gallery, prompt pages and documentation share the optional Google Analytics and AdSense
   scripts in their `<head>`.
6. **Write the documentation** ([`docs.mjs`](../scripts/lib/docs.mjs)): the README,
   CONTRIBUTING.md, this document and PRIVACY.md become the pages `docs/`, `docs/contributing/`,
   `docs/architecture/` and `privacy/`. Links between them lead to the pages, links to other files
   of the repository to GitHub, and the README's badges are left out.

The output is assembled in a temporary directory beside `dist/` and replaces it only after
generation succeeds. A failed generation leaves the previous output unchanged, although the
image cache may have been updated. If publishing fails, the build restores the previous output.
If restoration also fails, the error identifies the retained backup directory.
With `--strict`, warnings stop the build before output generation, preserving any previous build.

`npm run validate` (`build.mjs --check`) runs step 1 and reads every image, but writes nothing.
`npm run dev` builds, serves `dist/` and rebuilds when `content/`, `site/`, the documentation or
the site settings change.

## What dist/ contains

| Path                              | Contents                                                       |
| --------------------------------- | -------------------------------------------------------------- |
| `index.html`                      | The web app                                                    |
| `assets/<hash>/`                  | Its scripts and styles; the folder name changes with them      |
| `lang/<code>.json`                | Interface translations                                         |
| `data/index.json`                 | The index: every prompt, with its images, tags and dates       |
| `media/<category>/`               | The original images, in the same folders as in `content/`      |
| `media/thumbs/`, `media/display/` | WebP thumbnails (600×800) and display images (at most 1600 px) |
| `media/cards/`                    | Link-preview images (1200×630 JPEG)                            |
| `p/<category>/<name>/`            | The page of each prompt, e.g. `p/girl/photo/home/12/`          |
| `docs/`, `privacy/`               | The documentation and the privacy policy                       |
| `sitemap.xml`, `feed.xml`         | For search engines and feed readers (only when `url` is set)   |
| `manifest.webmanifest`, `icons/`  | For installing the site as an app                              |
| `404.html`                        | Shown for missing addresses; forwards old prompt addresses     |

Everything is a plain static file, so `dist/` can be served by GitHub Pages or any other static
host, under any sub-path.

## The index

`data/index.json` holds everything the app shows (shortened here):

```jsonc
{
  "version": 1, // changes when the format changes incompatibly
  "generatedAt": "2026-12-08T10:00:00.000Z",
  "build": { "version": "2026-12-08", "commit": "054ffe1", "sha": "054ffe1…" }, // footer "Version"
  "site": {
    "title": "Prompts",
    "url": "https://doctorlai.github.io/prompts/",
    "repository": "https://github.com/doctorlai/prompts",
    "branch": "main",
    // … the other keys of site.config.json
  },
  "categories": [
    { "id": "girl", "parent": null, "title": "Girl", "description": "", "count": 25 },
    {
      "id": "girl/illustration",
      "parent": "girl",
      "title": "Illustration",
      "description": "",
      "count": 2,
    },
    {
      "id": "girl/photo",
      "parent": "girl",
      "title": "Photography",
      "description": "",
      "count": 23,
    },
    /* … */
  ],
  "tags": [{ "id": "candid", "count": 12 } /* … */],
  "languages": [{ "id": "zh-Hans", "count": 17 } /* … */],
  "search": { "t2s": ["寫實…", "写实…"] }, // Traditional → Simplified pairs used by search
  "prompts": [
    {
      "id": "girl/photo/home/12",
      "category": "girl/photo/home",
      "slug": "12",
      "title": "Vintage apartment photo series (six poses)",
      "text": "成年东亚女性，…",
      "tags": ["series", "fashion" /* … */],
      "notes": "Append one of the six pose descriptions …",
      "language": "zh-Hans",
      "aspectRatio": null,
      "added": "2026-09-10T08:42:27.000Z",
      "path": "content/girl/photo/home/12.txt",
      "images": [
        {
          "file": "12-1.jpg",
          "label": "1",
          "width": 1122,
          "height": 1402,
          "bytes": 119839,
          "src": "media/girl/photo/home/12-1.jpg",
          "thumb": { "src": "media/thumbs/….webp", "width": 600, "height": 800 },
          "display": { "src": "media/display/….webp", "width": 1122, "height": 1402 },
        },
      ],
    },
  ],
}
```

Category ids are folder paths below `content/`, and a prompt's id is its category's id followed
by its name, so `content/girl/photo/home/night-kitchen.txt` has the id
`girl/photo/home/night-kitchen` in the category `girl/photo/home`. `categories` lists every
folder that holds prompts, directly or in a sub-folder, depth first: each folder comes before its
sub-folders (`parent`, null at the top level). Its `count` includes the prompts in the
sub-folders, as the category filter does.

## The web app

The app in `site/` is plain HTML, CSS and ES modules, loaded by the browser as they are: no
framework, no bundler and no runtime dependencies. It keeps its whole state in the URL hash, for
example `#/?q=kitchen&tags=night` or `#/prompt/girl/photo/home/12?image=3`, so every view can be
bookmarked and shared, the back button works, and no server-side routing is needed.

| Module                                   | Role                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `main.js`                                | Starts the app: loads the index and the translation, wires up the views and the URL               |
| `route.js`                               | Reads and writes the URL hash                                                                     |
| `catalog.js`                             | Search, filters (a category includes its sub-folders), facet counts, sorting and "More like this" |
| `search.js`                              | Normalizes text (case, width, Traditional → Simplified) and scores matches; the build uses it too |
| `gallery.js`                             | The filters (categories one folder level per row), the toolbar and the grid of cards              |
| `detail.js`                              | The prompt view: image viewer, prompt text, actions, similar prompts and comments                 |
| `disqus.js`                              | Loads the Disqus thread of the open prompt and the comment counts                                 |
| `i18n.js`                                | Translations, plural forms, and number and date formats                                           |
| `favorites.js`, `storage.js`, `theme.js` | Favorites, saved settings (all under the `prompts.` prefix) and the color theme                   |
| `dom.js`                                 | Small DOM helpers                                                                                 |

Text from the index is always inserted as text, never as HTML. Translations live in
`site/lang/<code>.json`; the app loads only the one it needs and translates the page in the
browser, so the HTML file itself stays in English.

## Prompt pages and shared links

Besides the app, the build writes a page for every prompt at `p/<category>/<name>/` (`p/<id>/`),
made by [`pages.mjs`](../scripts/lib/pages.mjs). It needs no JavaScript to show the images, the
prompt, the tags and similar prompts, and it carries:

- link-preview tags ([Open Graph](https://ogp.me/) and Twitter cards) with a 1200×630 image: the
  prompt's first image whole, over a blurred copy of itself;
- structured data for search engines ([schema.org](https://schema.org/CreativeWork)), and the tags
  as keywords and [Open Graph article](https://ogp.me/#type_article) tags;
- a short script in its `<head>` that forwards links ending in `#open` to the prompt in the app.

A prompt that moves to another folder gets a new id, and so a new page address. Its old address
then reaches `404.html`, which looks the prompt up by its name (`findMoved` in
[`catalog.js`](../site/src/catalog.js)) and forwards to the new page; the app does the same for
old `#/prompt/<id>` links. This works as long as no other prompt has the same name.

The pages' own text (buttons, labels) is in English; the prompt keeps its language, marked with
`lang` as in the app. The app itself shows the interface in the visitor's language.

The app's **Share** and **Copy link** buttons hand out the page's address with `#open`, for
example `https://doctorlai.github.io/prompts/p/girl/photo/home/12/#open?image=3`. Chat apps and
social networks ignore everything after the `#` and show a preview of the page; a person who
opens the link is taken to `#/prompt/girl/photo/home/12?image=3` in the app straight away.
Every value the build writes into the pages, the sitemap and the feed is escaped, and JSON
inside `<script>` cannot close the element.

## Tests

- **Unit tests** ([Vitest](https://vitest.dev/)) in `tests/unit/` cover the build, the content
  rules, the page renderers, search, routing, the translations and the DOM modules (with
  [happy-dom](https://github.com/capricorn86/happy-dom)). `npm run coverage` fails below 80%
  lines, branches, functions or statements.
- **Browser tests** ([Playwright](https://playwright.dev/)) in `tests/e2e/` run the built site
  in Chrome on a desktop and a phone screen. The tests stub Disqus, Google Analytics and
  AdSense and fail on unexpected console errors.

See [Scripts](../README.md#scripts) for the commands, and
[Continuous integration and deployment](../README.md#continuous-integration-and-deployment) for
what runs on GitHub.
