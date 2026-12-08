# Prompts

[![CI](https://github.com/doctorlai/prompts/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/doctorlai/prompts/actions/workflows/ci.yml)
[![Deploy](https://github.com/doctorlai/prompts/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/doctorlai/prompts/actions/workflows/deploy.yml)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fdoctorlai.github.io%2Fprompts%2F&label=website)](https://doctorlai.github.io/prompts/)
[![Version](https://img.shields.io/github/package-json/v/doctorlai/prompts?label=version)](CHANGELOG.md)
[![Last commit](https://img.shields.io/github/last-commit/doctorlai/prompts)](https://github.com/doctorlai/prompts/commits/main)
[![Commit activity](https://img.shields.io/github/commit-activity/m/doctorlai/prompts)](https://github.com/doctorlai/prompts/graphs/commit-activity)
[![License: MIT](https://img.shields.io/github/license/doctorlai/prompts)](LICENSE)

[![Prompts](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fprompts.json)](content)
[![Images](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fimages.json)](content)
[![UI languages](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fui-languages.json)](#languages)
[![JavaScript](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fjavascript.json)](https://github.com/search?q=repo%3Adoctorlai%2Fprompts+language%3AJavaScript&type=code)
[![Top language](https://img.shields.io/github/languages/top/doctorlai/prompts)](https://github.com/doctorlai/prompts)
[![Node.js](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fmain%2Fpackage.json&query=%24.engines.node&label=node&logo=nodedotjs&logoColor=white&color=339933)](https://nodejs.org/)
[![Code style: Prettier](https://img.shields.io/badge/code_style-prettier-ff69b4.svg)](https://prettier.io/)
[![Repo size](https://img.shields.io/github/repo-size/doctorlai/prompts)](https://github.com/doctorlai/prompts)

[![Stars](https://img.shields.io/github/stars/doctorlai/prompts?style=flat)](https://github.com/doctorlai/prompts/stargazers)
[![Forks](https://img.shields.io/github/forks/doctorlai/prompts?style=flat)](https://github.com/doctorlai/prompts/forks)
[![Watchers](https://img.shields.io/github/watchers/doctorlai/prompts?style=flat)](https://github.com/doctorlai/prompts/watchers)
[![Open issues](https://img.shields.io/github/issues/doctorlai/prompts)](https://github.com/doctorlai/prompts/issues)
[![Open pull requests](https://img.shields.io/github/issues-pr/doctorlai/prompts)](https://github.com/doctorlai/prompts/pulls)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Privacy policy](https://img.shields.io/badge/privacy-policy-blue)](PRIVACY.md)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/doctorlai/prompts)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/y0btg5r)

A searchable, multilingual gallery of AI image-generation prompts and the images they produced.
Everything is static: the prompts and images live in this repository, a build script indexes them
into a JSON file, and a small framework-free web page lets you search, filter and browse them. No
server and no account needed; comments are hosted by [Disqus](https://disqus.com/).

**Live site:** <https://doctorlai.github.io/prompts/>

## Features

- **Gallery** of every prompt with its cover image, title, a snippet, language and tags.
- **Instant search** across titles, tags and prompt text, with highlighted matches. All words
  must match, `"quoted phrases"` stay together and `-word` excludes. Traditional and Simplified
  Chinese match each other (`寫實` finds `写实`); letter case and full-width characters are
  ignored.
- **Filters** by category, language and tags (live counts), and sorting by relevance, newest,
  oldest or title.
- **Detail view** with an image viewer for all variants, the full prompt with one-click **Copy**,
  usage notes, metadata, and links to the original image and the source file on GitHub.
- **Comments** on every prompt with [Disqus](https://disqus.com/). The thread loads when you scroll
  to it and follows the interface language and theme, and the cards show how many comments each
  prompt has.
- **Favorites**: save prompts with ♡ and show only your favorites. They are stored in your browser
  and stay in sync between open tabs.
- **Random prompt** for inspiration (button or `R`), and **Share** through your device's share
  sheet, or a copied link where there is none.
- **25 interface languages**, including right-to-left layouts for Arabic, Persian and Hebrew. The
  site picks your browser's language and remembers your choice ([details](#languages)).
- **Light, dark or automatic theme**, following your system until you choose; links are yellow in
  dark mode.
- **Keyboard navigation** (`/` `←` `→` `J` `K` `C` `F` `R` `Esc` `?`) and deep links for every
  view: URLs are shareable and the browser back button works.
- **Fast**: small WebP thumbnails and display-size images are generated at build time; the large
  originals are only downloaded on request.
- **Validated content**: every build checks the files, problems show up as annotations in GitHub,
  and pull requests get a stricter [contribution check](CONTRIBUTING.md#automatic-checks).
- **Accessible and lightweight**: keyboard and screen-reader friendly, honours reduced motion, and
  loads nothing from other sites except Disqus for the comments ([privacy](PRIVACY.md)). The footer
  shows the version, e.g. `Version: 2026-12-08 (054ffe1)`, linked to its commit.

## Quick start

Requires [Node.js](https://nodejs.org/) 22.13 or newer.

```bash
npm install
npm start        # builds into dist/ and serves it at http://localhost:8080
```

`npm run dev` does the same but rebuilds whenever `content/` or `site/` changes (refresh the
browser to see the result).

> Opening `dist/index.html` directly from disk does not work: browsers block `file://` pages from
> loading the JSON index. Always use `npm start` (or any static web server).

## Repository layout

```text
content/                   Prompts and images: the source of truth
  girl/                    One folder per category
    01.txt                 Prompt text
    01.png                 Its image(s)
    01.json                Optional metadata (title, tags, notes, …)
site/                      The web app: plain HTML, CSS and ES modules (no framework)
  lang/                    Interface translations, one JSON file per language
scripts/                   build.mjs (content → dist/), serve.mjs, dev.mjs, badges.mjs and lib/
schema/                    JSON Schemas for the metadata files
tests/unit/                Unit, build and translation tests (Vitest)
tests/e2e/                 Browser tests (Playwright)
site.config.json           Site settings: title, address, links and comments
.github/workflows/         CI, coverage comments, deployment and badges
```

`dist/` (the built site), `.cache/` (generated images) and `coverage/` are created by the build
and tests, and ignored by git.

## Adding a prompt

Contributing from your own GitHub account? Follow [CONTRIBUTING.md](CONTRIBUTING.md): it covers the
content rules, opening a pull request and the checks that run on it. The steps below are the
quick version for maintainers.

1. Pick a category folder in `content/`, or create a new folder: every folder is a category.
2. Save the prompt as `<name>.txt` (UTF-8), for example `content/girl/14.txt`.
3. Put its images next to it, named `<name>.<ext>` or `<name>-<label>.<ext>`:
   - one image: `14.png`
   - several: `14-1.jpg`, `14-2.jpg`, … (sorted naturally, so `14-10` comes after `14-9`)
   - a non-numeric label such as `14-grok.jpg` is shown as a badge under the image.

   Supported formats: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`, at most 10 MB each.

4. Optionally add `<name>.json` with metadata (see below).
5. Run `npm run validate`, or simply push and let CI check it.

With write access this also works entirely in the browser: open the category folder on GitHub,
choose **Add file → Upload files**, drop the `.txt` and image files and commit to `main`. The site
redeploys automatically.

### Metadata

`<name>.json` is optional and every field in it is optional:

| Field      | Meaning                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| `title`    | Display title. Defaults to the file name: `night-kitchen` → "Night kitchen", `14` → "Girl #14".            |
| `tags`     | Tags used by the filters, e.g. `["portrait", "night"]`. Lower-cased; spaces become hyphens.                |
| `notes`    | Usage tips shown above the prompt, e.g. how to fill in placeholders.                                       |
| `model`    | Model or tool that generated the images.                                                                   |
| `source`   | URL the prompt came from (credit).                                                                         |
| `date`     | Date added, `YYYY-MM-DD`. Defaults to the date the `.txt` file was first committed (renames are followed). |
| `cover`    | Image file shown on the card and first in the viewer. Defaults to the first image.                         |
| `language` | `en`, `zh-Hans`, `zh-Hant`, `ja` or `ko`. Detected automatically when omitted.                             |

```json
{
  "title": "Midnight kitchen in the fridge light",
  "tags": ["iphone-snapshot", "candid", "kitchen", "night"],
  "notes": "Optional usage tip shown above the prompt."
}
```

VS Code validates these files against [`schema/prompt.schema.json`](schema/prompt.schema.json)
automatically. A category can have a display name and description in
`content/<category>/_category.json`, e.g. `{"title": "Portraits", "description": "…"}`.

Aspect ratios mentioned in the prompt text (such as `9:16` or `4：5`) are detected and shown.

## How it works

`npm run build` turns `content/` into a static site in `dist/`:

1. **Scan and validate.** Pair images with prompts and check the metadata. Errors (such as
   invalid JSON or an unknown field) stop the build; warnings (such as a prompt without images
   yet) are reported but do not.
2. **Describe.** Detect the language and aspect ratio, and read each prompt's "added" date from
   git history.
3. **Optimize images** with [sharp](https://sharp.pixelplumbing.com/): 600×800 WebP thumbnails
   cropped around the most interesting region, and display images of at most 1600 px. They are
   cached in `.cache/`, so rebuilds are fast.
4. **Write the index** `dist/data/index.json`, the single file the web app loads, and copy the
   app into `dist/` (its scripts go into a content-hashed folder so browsers never mix versions).
   The index also records the version shown in the footer: the date and hash of the commit that
   was built.

```jsonc
{
  "version": 1,
  "generatedAt": "2026-12-08T10:00:00.000Z",
  "build": { "version": "2026-12-08", "commit": "054ffe1", "sha": "054ffe1…" }, // footer "Version"
  "site": {
    "title": "Prompts",
    "repository": "https://github.com/doctorlai/prompts",
    "branch": "main",
  },
  "categories": [{ "id": "girl", "title": "Girl", "description": "", "count": 16 }],
  "tags": [{ "id": "candid", "count": 10 } /* … */],
  "languages": [{ "id": "zh-Hans", "count": 11 } /* … */],
  "search": { "t2s": ["寫實…", "写实…"] }, // Traditional → Simplified pairs used by search
  "prompts": [
    {
      "id": "girl/12",
      "title": "Vintage apartment photo series (six poses)",
      "text": "成年东亚女性，…",
      "tags": ["series", "fashion" /* … */],
      "notes": "Append one of the six pose descriptions …",
      "language": "zh-Hans",
      "aspectRatio": null,
      "added": "2026-09-10T08:42:27.000Z",
      "path": "content/girl/12.txt",
      "images": [
        {
          "file": "12-1.jpg",
          "label": "1",
          "width": 1122,
          "height": 1402,
          "bytes": 119839,
          "src": "media/girl/12-1.jpg",
          "thumb": { "src": "media/thumbs/….webp", "width": 600, "height": 800 },
          "display": { "src": "media/display/….webp", "width": 1122, "height": 1402 },
        },
      ],
    },
  ],
}
```

The web app keeps all of its state in the URL hash (`#/?q=kitchen&tags=night` or
`#/prompt/girl/12?image=3`), so it needs no server-side routing and works on any static host,
under any sub-path.

## Searching and keyboard shortcuts

| Search             | Finds prompts that…               |
| ------------------ | --------------------------------- |
| `kitchen night`    | contain both words                |
| `"iPhone 手机"`    | contain the exact phrase          |
| `office -candid`   | contain "office" but not "candid" |
| `写实` (or `寫實`) | contain the word in either script |

| Key     | Action                                                 |
| ------- | ------------------------------------------------------ |
| `/`     | Focus the search box                                   |
| `Esc`   | Clear the search, or close the open prompt             |
| `←` `→` | Previous / next image, continuing into the next prompt |
| `K` `J` | Previous / next prompt                                 |
| `C`     | Copy the open prompt                                   |
| `F`     | Add the open prompt to your favorites, or remove it    |
| `R`     | Open a random prompt                                   |
| `?`     | Show the shortcuts                                     |

In right-to-left languages the arrow keys follow the layout: `→` goes to the previous image.

## Languages

The interface is available in 25 languages: English, 简体中文, 繁體中文, Español, हिन्दी, العربية,
Português (Brasil), বাংলা, Русский, 日本語, Deutsch, Français, 한국어, Italiano, Türkçe, Tiếng Việt,
Bahasa Indonesia, ไทย, Polski, Nederlands, Українська, فارسی, Bahasa Melayu, Svenska and עברית.

On the first visit the site picks the best match for your browser's languages (Chinese by script:
`zh-TW`, `zh-HK` and `zh-Hant` get Traditional, other Chinese variants Simplified) and falls back
to English. Choose another language with the 🌐 menu; the choice is saved in your browser.

Each language is one file in [`site/lang/`](site/lang), with the same keys as
[`en.json`](site/lang/en.json). Tests check that every file is complete, keeps the placeholders
and uses the right plural forms. Improving a translation or adding a language is a small pull
request: see [Translating the interface](CONTRIBUTING.md#translating-the-interface).

## Scripts

| Command                      | What it does                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm start`                  | Build, then serve `dist/` at <http://localhost:8080>                                                                     |
| `npm run dev`                | Build, serve and rebuild on every change                                                                                 |
| `npm run build`              | Build into `dist/` (add `-- --strict` to fail on warnings)                                                               |
| `npm run validate`           | Check the content without writing anything                                                                               |
| `npm run check:contribution` | Check the prompts and images you changed against the [contribution rules](CONTRIBUTING.md) (CI runs it on pull requests) |
| `npm run serve`              | Serve an existing `dist/` (`PORT=3000 npm run serve` to change port)                                                     |
| `npm run format`             | Format all files with Prettier (`npm run format:check` only checks)                                                      |
| `npm run lint`               | ESLint and Prettier checks (`npm run lint:fix` fixes what it can)                                                        |
| `npm test`                   | Unit, build and translation tests with Vitest (`npm run test:watch` re-runs on changes)                                  |
| `npm run coverage`           | The unit tests with a coverage report in `coverage/`; fails below 80% lines, branches, functions or statements           |
| `npm run test:e2e`           | Browser tests on desktop and mobile; run `npm run test:e2e:install` once first                                           |
| `npm run check`              | Everything: lint, coverage, build and browser tests                                                                      |
| `npm run ci`                 | `check` plus the contribution check, like CI                                                                             |
| `npm run clean`              | Delete `dist/`, `.cache/`, `coverage/` and test results                                                                  |

## Continuous integration and deployment

| Workflow                                                   | When                               | What it does                                                                                                                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [CI](.github/workflows/ci.yml)                             | Pull requests and pushes to `main` | **Lint**, **Unit tests** on Node 22 and 26 with coverage thresholds, **Check contribution** (pull requests only, see [CONTRIBUTING.md](CONTRIBUTING.md#automatic-checks)) and **Build and end-to-end tests** |
| [Coverage comment](.github/workflows/coverage-comment.yml) | After CI, for pull requests        | Posts the coverage report on the pull request. CI comments directly on pull requests from this repository; this workflow does it for forks, whose CI token is read-only, without running their code          |
| [Deploy](.github/workflows/deploy.yml)                     | Pushes to `main`, or manually      | Builds the site and publishes it to GitHub Pages                                                                                                                                                             |
| [Badges](.github/workflows/badges.yml)                     | Pushes to `main`, daily, manually  | Writes the JavaScript share, prompt, image and language counts for the badges above to the `badges` branch (`main` is protected)                                                                             |
| [Dependabot](.github/dependabot.yml)                       | Monthly                            | Opens grouped updates for npm packages and GitHub Actions                                                                                                                                                    |

**One-time setup** in the repository settings on GitHub:

1. **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**. Until then the
   Deploy workflow fails; the checks still run.
2. **Settings → Rules → Rulesets:** protect `main` and require the CI checks (see
   [For maintainers](CONTRIBUTING.md#for-maintainers)).
3. **Settings → Code security → Private vulnerability reporting:** enable it, so that
   [security reports](SECURITY.md) can be sent privately.
4. **Settings → General → Features → Sponsorships** (optional): shows a **Sponsor** button on the
   repository page, linking to Buy Me a Coffee as set in [`FUNDING.yml`](.github/FUNDING.yml).

The `badges` branch is created by the first run of the Badges workflow, and fork pull requests get
coverage comments once `coverage-comment.yml` is on `main`.

`dist/` is a plain folder of static files, so it can also be uploaded to any other static host
(Cloudflare Pages, Netlify, S3, …).

## Site settings

[`site.config.json`](site.config.json) holds the site-wide settings. The build checks them, and
any of them can be left out:

| Key            | Meaning                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `title`        | Site name, shown in the header and the browser tab.                                                                                 |
| `description`  | Short description for search engines and link previews.                                                                             |
| `url`          | Public address of the site, e.g. `https://doctorlai.github.io/prompts/`. Comment threads link to `<url>#!/prompt/<id>`.             |
| `repository`   | GitHub repository, for the source links and the commit in the footer.                                                               |
| `branch`       | Branch for the **View on GitHub** links (default `main`).                                                                           |
| `buyMeACoffee` | Buy Me a Coffee page (`https://…`), linked in the header, the prompt view and the footer. Empty: no coffee links.                   |
| `disqus`       | [Disqus](https://disqus.com/) shortname for the comments under each prompt and the comment counts on the cards. Empty: no comments. |

Each prompt has its own Disqus thread, named `prompt/<id>` (for example `prompt/girl/12`), so its
comments stay with it when the site moves. Moderate the comments in the
[Disqus admin](https://disqus.com/admin/), and under **Settings → Advanced → Trusted Domains**
add `doctorlai.github.io` (plus `localhost` and `127.0.0.1` to see the comments when testing) so
that other sites cannot show them.

## Contributing and support

Enjoying the prompts? You can [buy me a coffee](https://buymeacoffee.com/y0btg5r) ☕. The site
links to it in the header, in the prompt view and in the footer.

Prompts, images, translations and improvements are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
explains the content guidelines, how to open a pull request (in the browser or with git) and the
checks that run on it. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

- Questions and problems: [SUPPORT.md](SUPPORT.md)
- Security issues: [SECURITY.md](SECURITY.md) (please report privately)
- What the site stores and sends: [PRIVACY.md](PRIVACY.md)
- Release notes: [CHANGELOG.md](CHANGELOG.md)

## License

[MIT](LICENSE). Traditional/Simplified Chinese matching uses character data from
[OpenCC](https://github.com/BYVoid/OpenCC) (Apache-2.0) via
[opencc-js](https://github.com/nk2028/opencc-js).
