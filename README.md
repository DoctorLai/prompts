# Prompts

<!-- badges:start (left out of the site's documentation page) -->

[![CI](https://github.com/doctorlai/prompts/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/doctorlai/prompts/actions/workflows/ci.yml)
[![Deploy](https://github.com/doctorlai/prompts/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/doctorlai/prompts/actions/workflows/deploy.yml)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fdoctorlai.github.io%2Fprompts%2F&label=website)](https://doctorlai.github.io/prompts/)
[![Version](https://img.shields.io/github/package-json/v/doctorlai/prompts?label=version)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/github/license/doctorlai/prompts)](LICENSE)

[![Prompts](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fprompts.json)](content)
[![Images](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fimages.json)](content)
[![UI languages](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdoctorlai%2Fprompts%2Fbadges%2Fui-languages.json)](#languages)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Privacy policy](https://img.shields.io/badge/privacy-policy-blue)](PRIVACY.md)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/y0btg5r)

<details>
<summary>Repository activity and languages</summary>

[![Last commit](https://img.shields.io/github/last-commit/doctorlai/prompts)](https://github.com/doctorlai/prompts/commits/main)
[![Commit activity](https://img.shields.io/github/commit-activity/m/doctorlai/prompts)](https://github.com/doctorlai/prompts/graphs/commit-activity)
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

</details>

<!-- badges:end -->

A searchable, multilingual gallery of AI image-generation prompts and the images they produced.
Everything is static: the prompts and images live in this repository, a build script indexes them
into a JSON file, and a small framework-free web app lets you search, filter and browse them. No
server and no account needed; comments are hosted by [Disqus](https://disqus.com/).

**Live site:** <https://doctorlai.github.io/prompts/> ·
**Documentation:** <https://doctorlai.github.io/prompts/docs/>

<p align="center">
  <img src="docs/images/gallery.webp" width="76%" alt="The gallery in the dark theme: the search box, the category filter with its sub-categories, the language and tag filters, and cards with each prompt's image, title, the start of the prompt and its tags" />
  <img src="docs/images/prompt-mobile.webp" width="22%" alt="A prompt opened on a phone: its image, its category path, language, aspect ratio and date, the title, the tags and its usage notes" />
</p>

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Adding a prompt](#adding-a-prompt)
- [Searching and keyboard shortcuts](#searching-and-keyboard-shortcuts)
- [Languages](#languages)
- [Sharing, search engines and feeds](#sharing-search-engines-and-feeds)
- [Scripts](#scripts)
- [Continuous integration and deployment](#continuous-integration-and-deployment)
- [Site settings](#site-settings)
- [How it works](#how-it-works)
- [Contributing and support](#contributing-and-support)
- [License](#license)

## Features

**Find prompts**

- **Instant search** across titles, tags and prompt text, with highlighted matches. All words
  must match, `"quoted phrases"` stay together and `-word` excludes. Traditional and Simplified
  Chinese match each other (`寫實` finds `写实`); letter case and full-width characters are
  ignored.
- **Filters** by category (with sub-categories), language and tags, with live counts, and sorting
  by relevance, newest, oldest or title.
- **Prompt view** with an image viewer for all variants, the full prompt with one-click **Copy**,
  usage notes, metadata, and links to the original image and the source file on GitHub.
- **More like this**: prompts that share tags with the one you are looking at.
- **Random prompt** for inspiration (button or `R`).

**Share and discuss**

- **A page for every prompt**: links shared in chat apps and social networks show the image, the
  title and the start of the prompt, and search engines can find every prompt
  ([details](#sharing-search-engines-and-feeds)).
- **Share** through your device's share sheet, or copy a link where there is none. The link opens
  the same prompt and image in the gallery.
- **Comments** on every prompt with [Disqus](https://disqus.com/). The thread loads when you scroll
  to it and follows the interface language and theme, and the cards show how many comments each
  prompt has.
- **Feed** of the newest prompts for feed readers.

**Make it yours**

- **Favorites**: save prompts with ♡ and show only your favorites. They are stored in your browser
  and stay in sync between open tabs.
- **25 interface languages**, including right-to-left layouts for Arabic, Persian and Hebrew. The
  site picks your browser's language and remembers your choice ([details](#languages)).
- **Light, dark or automatic theme**, following your system until you choose; links are yellow in
  dark mode.
- **Installable** as an app on phones and computers, with its own icon and window.
- **Keyboard navigation** (`/` `←` `→` `J` `K` `C` `F` `R` `Esc` `?`) and deep links for every
  view: addresses can be bookmarked and shared, and the back button works.

**Under the hood**

- **Fast**: small WebP thumbnails and display-size images are generated at build time; the large
  originals are only downloaded on request.
- **Validated content**: every build checks the files, problems show up as annotations in GitHub,
  and pull requests get a stricter [contribution check](CONTRIBUTING.md#automatic-checks).
- **Accessible**: keyboard and screen-reader friendly, with support for reduced motion. The footer
  shows the version, e.g. `Version: 2026-12-08 (054ffe1)`, linked to its commit.

See the [privacy policy](PRIVACY.md) for how the site uses Google Analytics, Google AdSense and Disqus.

## Quick start

Requires [Node.js](https://nodejs.org/) 22.13 or newer.

```bash
npm install
npm start        # builds into dist/ and serves it at http://localhost:8080
```

`npm run dev` does the same but rebuilds whenever `content/`, `site/`, `site.config.json` or the
documentation changes (refresh the browser to see the result).

> Opening `dist/index.html` directly from disk does not work: browsers block `file://` pages from
> loading the JSON index. Always use `npm start` (or any static web server).

## Adding a prompt

Contributing from your own GitHub account? Follow [CONTRIBUTING.md](CONTRIBUTING.md): it covers the
content rules, opening a pull request and the checks that run on it. The steps below are the
quick version for maintainers.

1. Pick a category folder in `content/`, or create a new folder: every folder is a category, and
   folders can be nested to make sub-categories (see [Categories](#categories)).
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
| `source`   | Valid HTTP or HTTPS URL the prompt came from (credit).                                                     |
| `date`     | Date added, `YYYY-MM-DD`. Defaults to the date the `.txt` file was first committed (renames are followed). |
| `cover`    | Image file shown on the card and first in the viewer. Defaults to the first image.                         |
| `language` | `en`, `zh-Hans`, `zh-Hant`, `ja` or `ko`. Detected automatically when omitted.                             |

Dates are displayed in UTC in both the gallery and the prompt pages. A `date` override must be
a real calendar date.

```json
{
  "title": "Midnight kitchen in the fridge light",
  "tags": ["iphone-snapshot", "candid", "home", "kitchen", "night", "手机随拍", "抓拍", "居家"],
  "notes": "Optional usage tip shown above the prompt."
}
```

VS Code validates these files against [`schema/prompt.schema.json`](schema/prompt.schema.json)
automatically.

Aspect ratios mentioned in the prompt text (such as `9:16` or `4：5`) are detected and shown.

### Categories

Every folder in `content/` is a category, and folders can be nested to any depth to group
related prompts:

```text
content/
  girl/                       category "Girl"
    illustration/             sub-category of "Girl"
      ugly-drawing.txt        the prompt girl/illustration/ugly-drawing
    photo/                    sub-category of "Girl"
      _category.json          optional: {"title": "Photography", "description": "…"}
      home/                   sub-category of "Photography"
        night-kitchen.txt     the prompt girl/photo/home/night-kitchen
```

- The gallery's **Category** filter lists the top-level categories. Choosing one shows its
  sub-categories in a row below, and so on; choosing the selected one again goes back up a
  level. Where a level has only one category, as `girl/` is here, its sub-categories show right
  away. A category includes the prompts of all its sub-categories, and the prompt view links
  every level, e.g. Girl › Photography › Home.
- A category is named after its folder (`home` → "Home"), unless an optional `_category.json`
  in the folder sets a `title` (and a `description`). VS Code validates these files against
  [`schema/category.schema.json`](schema/category.schema.json).
- A prompt's id is its path in `content/` without `.txt`, such as `girl/photo/home/night-kitchen`.
  It is part of the prompt's address, so moving a prompt to another folder (its `.txt` file
  together with its `.json` file and images) gives it a new address. It keeps its "added" date,
  and links to its old address still lead to it as long as no other prompt has the same name,
  but favorites saved in browsers and its comments stay with the old id.
- Files and folders whose names start with `_` or `.` are skipped, apart from `_category.json`:
  a folder such as `content/_drafts/` stays off the site.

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

The page is translated in your browser, so its HTML (what **View source** shows and search engines
read) is always in English; the prompts in it keep their own languages. To describe the site in
other languages too, write its [`description`](#site-settings) in them, as this site does in
English and Chinese.

Each language is one file in [`site/lang/`](site/lang), with the same keys as
[`en.json`](site/lang/en.json). Tests check that every file is complete, keeps the placeholders
and uses the right plural forms. Improving a translation or adding a language is a small pull
request: see [Translating the interface](CONTRIBUTING.md#translating-the-interface).

## Sharing, search engines and feeds

Besides the app, the build writes a page for every prompt at `p/<category>/<name>/`, for example
<https://doctorlai.github.io/prompts/p/girl/photo/home/12/> for `content/girl/photo/home/12.txt`.
It shows the images, the prompt and similar prompts without needing JavaScript, and it carries
what chat apps, social networks and search engines look for: a 1200×630 preview image, the
title and the start of the prompt as its description, the tags as keywords, and structured data.

- **Share** and **Copy link** in the prompt view hand out the address of that page with `#open`,
  e.g. `…/p/girl/photo/home/12/#open?image=3`. Link previews ignore the part after `#` and show
  the page; people who open the link go straight to the prompt (and image) in the gallery.
- **[`sitemap.xml`](https://doctorlai.github.io/prompts/sitemap.xml)** lists the gallery, the
  documentation and every prompt page with its images. To get the prompts into Google sooner, add
  the site to [Google Search Console](https://search.google.com/search-console) and submit the
  sitemap there.
  (A `robots.txt` cannot point to it: that file only works at the root of `doctorlai.github.io`,
  which this project site does not control.)
- **[`feed.xml`](https://doctorlai.github.io/prompts/feed.xml)** is an Atom feed of the 50 newest
  prompts, each with its first image, for feed readers.
- **The gallery's HTML** lists every prompt as the app's cards show it (the title, the start of
  the prompt and the first tags) with a link to its page, for search engines that do not run
  JavaScript. Browsers without JavaScript show this list instead of the app. Its keywords are the
  20 most used tags.
- **The [documentation](https://doctorlai.github.io/prompts/docs/)** is made from this README,
  [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](docs/ARCHITECTURE.md), and the
  [privacy policy](https://doctorlai.github.io/prompts/privacy/) from [PRIVACY.md](PRIVACY.md), so
  edit these files to change the pages. The site's footer links to both.
- **`404.html`** is the page GitHub Pages shows for an address that does not exist, with a link
  to the gallery. The old address of a prompt that moved to another folder forwards to its new
  page instead, as long as no other prompt has the same name.

The sitemap, the feed and the absolute addresses in link previews need the site's public address,
`url` in [`site.config.json`](#site-settings); without it they are left out. The 404 page uses it
to find the site's folder (`/prompts/`), and assumes the site is at the root of its host without
it.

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
   repository page with the links in [`FUNDING.yml`](.github/FUNDING.yml).

The `badges` branch is created by the first run of the Badges workflow, and fork pull requests get
coverage comments once `coverage-comment.yml` is on `main`.

`dist/` is a plain folder of static files, so it can also be uploaded to any other static host
(Cloudflare Pages, Netlify, S3, …).

## Site settings

[`site.config.json`](site.config.json) holds the site-wide settings. The build checks them.
All are optional unless noted.

| Key                | Meaning                                                                                                                                                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`            | Site name, shown in the header and the browser tab, and the app's name when installed.                                                                                                                                           |
| `description`      | Short description for search engines, link previews and the feed.                                                                                                                                                                |
| `url`              | Public address of the site, e.g. `https://doctorlai.github.io/prompts/`. Needed for link-preview images, the sitemap and the feed ([details](#sharing-search-engines-and-feeds)); comment threads link to `<url>#!/prompt/<id>`. |
| `repository`       | GitHub repository (`https://…`), for the source links and the commit in the footer.                                                                                                                                              |
| `branch`           | Branch for the **View on GitHub** links (default `main`).                                                                                                                                                                        |
| `buyMeACoffee`     | Buy Me a Coffee page (`https://…`), linked in the header, the prompt view and the footer. Empty: no coffee links.                                                                                                                |
| `disqus`           | [Disqus](https://disqus.com/) shortname for the comments under each prompt and the comment counts on the cards. Empty: no comments.                                                                                              |
| `analyticsEnabled` | `true` loads the shared [Google Analytics script](https://doctorlai.github.io/ga.js).                                                                                                                                            |
| `adsenseEnabled`   | `true` loads Google AdSense. Configure Auto ads in AdSense.                                                                                                                                                                      |
| `adsenseClientId`  | AdSense client ID (`ca-pub-` followed by 16 digits). Required when `adsenseEnabled` is `true`.                                                                                                                                   |

The build adds a final `/` to `url` when it is missing, so generated links keep the site's
sub-path.

Both Google scripts are enabled here on the gallery, the prompt pages and the documentation. To
disable either one, set its switch to `false` (or omit it) and rebuild. You can keep the client ID
in place.

Each prompt has its own Disqus thread, named `prompt/<id>` (for example
`prompt/girl/photo/home/12`), so its comments stay with it when the site moves. Moving the
prompt to another folder changes its id, and so starts a new thread (see
[Categories](#categories)). Moderate the comments in the
[Disqus admin](https://disqus.com/admin/), and under **Settings → Advanced → Trusted Domains**
add `doctorlai.github.io` (plus `localhost` and `127.0.0.1` to see the comments when testing) so
that other sites cannot show them.

## How it works

`npm run build` turns `content/` into a static site in `dist/`. It validates the files, detects
each prompt's language and aspect ratio, reads the "added" dates from git history, makes WebP
thumbnails and display images (cached in `.cache/`), and writes the JSON index the app loads,
the prompt pages, the documentation, the sitemap, the feed and the app icons. The web app is plain
HTML, CSS and ES modules without a framework. It keeps its whole state in the URL hash (`#/?q=kitchen&tags=night`
or `#/prompt/girl/photo/home/12?image=3`), so it works on any static host, under any sub-path.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) describes the repository layout, the build steps,
the generated files, the index format and the modules of the web app.

## Contributing and support

Enjoying the prompts? You can [buy me a coffee](https://buymeacoffee.com/y0btg5r) ☕. The site
links to it in the header, in the prompt view and in the footer.

Prompts, images, translations and improvements are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
explains the content guidelines, how to open a pull request (in the browser or with git) and the
checks that run on it. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

- Questions and problems: [SUPPORT.md](SUPPORT.md)
- Questions about the code: [Ask DeepWiki](https://deepwiki.com/doctorlai/prompts)
- Security issues: [SECURITY.md](SECURITY.md) (please report privately)
- What the site stores and sends: [PRIVACY.md](PRIVACY.md)
- Release notes: [CHANGELOG.md](CHANGELOG.md)

## License

[MIT](LICENSE). Traditional/Simplified Chinese matching uses character data from
[OpenCC](https://github.com/BYVoid/OpenCC) (Apache-2.0) via
[opencc-js](https://github.com/nk2028/opencc-js).
