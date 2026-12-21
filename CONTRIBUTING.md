# Contributing

Thanks for sharing your prompts! New prompts and images are added with a pull request (PR). You
can do everything in the browser on GitHub; no tools are required. Every pull request is checked
automatically, so you will see right away if something needs fixing. Translations and
improvements to the site are welcome too.

Please follow the [code of conduct](CODE_OF_CONDUCT.md) in issues, pull requests and reviews.

- [Content guidelines](#content-guidelines)
- [What to submit](#what-to-submit)
- [Option A: in your browser](#option-a-in-your-browser)
- [Option B: with git and Node.js](#option-b-with-git-and-nodejs)
- [Automatic checks](#automatic-checks)
- [Review](#review)
- [Translating the interface](#translating-the-interface)
- [Improving the site itself](#improving-the-site-itself)
- [For maintainers](#for-maintainers)

## Content guidelines

Pull requests that do not follow these rules will be closed.

- **Adults only.** Every person in a prompt or image must clearly be an adult.
- **No nudity or sexually explicit content**, and nothing violent, hateful or illegal.
- **No real people.** Do not submit images of identifiable real people (celebrities, friends,
  …) or prompts aimed at them, and do not use someone's photo as the reference for a sample image
  without their consent.
- **Your own work, or credited.** Submit images you generated yourself. If the prompt comes from
  someone else, credit them in the `source` field and make sure they allow sharing.
- **Real results.** Images must be actual outputs of the submitted prompt. Cropping is fine;
  watermarks, logos and heavy edits are not.
- **Follow the terms of use** of the model or tool you used.
- By contributing, you agree to publish your prompt and images under this repository's
  [MIT license](LICENSE).

## What to submit

Each prompt is a small set of files in a category folder (or a sub-folder of one) under
[`content/`](content):

```text
content/girl/
  rainy-cafe.txt       the prompt, exactly as you used it
  rainy-cafe.json      its title, tags and notes (a title and tags are required for new prompts)
  rainy-cafe.jpg       one image…
  rainy-cafe-1.jpg     …or several: rainy-cafe-1.jpg, rainy-cafe-2.jpg, …
```

- **Names** use lowercase letters, digits and hyphens: `rainy-cafe`, not `Rainy Cafe` or
  `rainy_cafe`. Other scripts are fine too (`深夜-厨房`). Images start with the prompt's name,
  optionally followed by `-` and a label, usually a number.
- **Category:** put the prompt in an existing folder when one fits. A new folder creates a new
  category, and a folder inside another one a sub-category (`content/girl/photo/`); folder names
  follow the same naming rules.
- **Prompt text:** any language, saved as UTF-8. Keep placeholders such as `【…】` and explain how to
  fill them in under `notes`.
- **Images:** `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif` or `.avif`, **at most 10 MB each** and each one
  different. JPEG or WebP files are usually much smaller than PNG.
- **Metadata:** the `.json` file needs a `title` and at least one tag. Please add `notes` too: a
  sentence or two on using the prompt, such as how to fill in its placeholders or what to change
  for variations.

  ```json
  {
    "title": "Rainy cafe by the window",
    "tags": ["cafe", "candid", "daylight"],
    "notes": "Change the drink and the weather in the first sentence to make variations."
  }
  ```

  Reuse existing tags when they fit (they are all listed in the site's **Tags** filter); tags are
  lowercase words joined by hyphens. The main styles and scenes also have a Chinese tag, such as
  `抓拍` next to `candid` or `居家` next to `home`: add it too when you use one of those. Optional
  fields such as `model` (the tool you used) and `source` are described under
  [Metadata](README.md#metadata) in the README.

## Option A: in your browser

1. Prepare the files on your computer and name them as described above.
2. Click **Fork** at the top of this repository's page to copy it to your account.
3. In your fork, open the category folder (for example `content/girl/photo/home`), choose **Add
   file → Upload files** and drop all your files. You can also write the `.txt` and `.json` files
   in the browser with **Add file → Create new file**.
4. Commit the files with a short message such as "Add rainy-cafe prompt".
5. On your fork's main page, choose **Contribute → Open pull request**, fill in the checklist and
   create the pull request.
6. Wait for the [checks](#automatic-checks). If one fails, open its **Details** to see what to fix:
   content problems are also shown next to the files in the **Files changed** tab. Fix them in
   your fork (uploading a file with the same name replaces it), and the pull request updates and
   re-runs the checks automatically.

## Option B: with git and Node.js

You need [Node.js](https://nodejs.org/) 22.13 or newer.

```bash
git clone https://github.com/<your-account>/prompts.git   # your fork
cd prompts
npm install
git switch -c add-rainy-cafe

# add your files under content/<category>/, then:
npm run check:contribution   # the rules CI applies to your pull request
npm start                    # preview the site at http://localhost:8080

git add content
git commit -m "Add rainy-cafe prompt"
git push -u origin add-rainy-cafe
```

Then open a pull request from your branch. `npm run check:contribution` compares your work,
including uncommitted files, with `origin/main`. If your fork is behind, compare with this
repository instead:

```bash
git remote add upstream https://github.com/doctorlai/prompts.git
git fetch upstream
npm run check:contribution -- --base upstream/main
```

## Automatic checks

Every pull request runs these checks, and all of them must pass before it can be merged:

| Check                          | What it verifies                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Check contribution**         | The prompts and images you added or changed follow the rules above: names, a title and tags for new prompts, at least one image per prompt, readable and unique images of at most 10 MB, valid metadata, no unsupported or misplaced files. |
| **Build and end-to-end tests** | The site builds, every image is served, every prompt opens in a real browser (desktop and mobile), and search, filters, navigation, languages, themes and favorites work.                                                                   |
| **Unit tests (Node 22 / 26)**  | The build scripts, the search logic and the translations, with at least 80% test coverage of lines, branches, functions and statements.                                                                                                     |
| **Lint**                       | Code style of the site and scripts (your content files are not affected).                                                                                                                                                                   |

A bot also comments the test coverage on the pull request, like this:

```text
Coverage Report
Status  Category    Percentage       Covered / Total
🔵      Lines       96.7% (🎯 80%)   967 / 1000
🔵      Statements  95.43% (🎯 80%)  1130 / 1184
🔵      Functions   97.33% (🎯 80%)  219 / 225
🔵      Branches    89.69% (🎯 80%)  696 / 776
```

If this is your first pull request here, a maintainer may need to approve the run before the
checks start.

## Review

A maintainer checks the content against the [guidelines](#content-guidelines), may suggest or
make small edits (for example to titles and tags), and merges the pull request. The site updates
automatically a few minutes later.

## Translating the interface

The site's own texts (buttons, labels, messages) are translated into 25 languages. Each language
is one file in [`site/lang/`](site/lang), named by its language code (`de.json`, `zh-TW.json`,
…) with the same keys as [`en.json`](site/lang/en.json):

```json
{
  "toolbar.random": "Zufällig",
  "viewer.show": "Bild {index} von {count} anzeigen",
  "toolbar.count": { "one": "{count} Prompt", "other": "{count} Prompts" }
}
```

- Keep every `{placeholder}`: it is replaced by a number, a name or a code example.
- Texts that depend on a number are objects with one entry per
  [plural form](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html)
  of the language (`one`, `few`, `many`, `other`, …); `other` is required. A form used for exactly
  one number, such as Arabic `two`, may spell the number out instead of using `{count}`. Languages
  without plural forms, such as Chinese, can use a plain string.
- Prefer the terms people see in other apps in that language, and keep `npm start`, URLs and key
  names untranslated.

To **improve a translation**, edit its file and run `npm test`: it checks that the file has every
key, keeps the placeholders and uses the plural forms of the language. You can also edit the file
in the browser on GitHub (Option A above) and let CI run the checks.

To **add a language**, copy `en.json` to `<code>.json`, translate it, add the language to
`LOCALES` in [`site/src/i18n.js`](site/src/i18n.js) with its name in that language (and
`dir: 'rtl'` for right-to-left scripts), and run `npm test`.

To **add a new text** to the site, add the key to `en.json` and to every other language file
(copy the English text if you cannot translate it; it can be improved later). Static texts in
[`site/index.html`](site/index.html) use `data-i18n="key"` (or `data-i18n-title`,
`data-i18n-aria-label`, `data-i18n-placeholder`) and keep the English text in the markup.

## Improving the site itself

Fixes and improvements to the site, the build or the docs are welcome too.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the build and the web app work.

- `npm run dev` builds the site, serves it and rebuilds on every change.
- `npm run check` runs everything CI runs: lint, unit tests with coverage, build and browser
  tests. The browser tests need a one-time `npm run test:e2e:install`.
- Add or update tests for behaviour you change: unit tests live in `tests/unit/` (Vitest), browser
  tests in `tests/e2e/` (Playwright). `npm run coverage` fails below 80% coverage and writes an
  HTML report to `coverage/index.html`.
- Keep the site free of runtime dependencies (plain HTML, CSS and ES modules). Insert text from
  the index as text, never as HTML, and build the HTML of the prompt pages with the `markup`
  template in [`scripts/lib/pages.mjs`](scripts/lib/pages.mjs), which escapes every value. Store browser data
  through [`site/src/storage.js`](site/src/storage.js), which prefixes every key with `prompts.`
  (all project sites of a GitHub account share one origin).
- Run `npm run format` before committing, and add a line under **Unreleased** in
  [CHANGELOG.md](CHANGELOG.md) for changes users will notice.

## For maintainers

To make the checks mandatory, add a branch ruleset (or branch protection rule) for `main` under
**Settings → Rules → Rulesets** that requires these status checks: **Lint**, **Unit tests (Node 22)**, **Unit tests (Node 26)**, **Check contribution** and **Build and end-to-end tests**. If you
still commit directly to `main`, add yourself to the bypass list. Leave the `badges` branch
unprotected: the Badges workflow replaces its single commit.

Comments on the site are hosted by Disqus (see [Site settings](README.md#site-settings)). Moderate
them in the [Disqus admin](https://disqus.com/admin/), following the same rules as the
[code of conduct](CODE_OF_CONDUCT.md).

Versions use the release date (`YYYY.M.D` in `package.json`, for example `2026.12.8`). To release,
set the version, move the **Unreleased** notes in [CHANGELOG.md](CHANGELOG.md) under a heading
with that version and date, and merge to `main`; the Deploy workflow publishes the site. The site
footer shows the date and commit of the deployed build.
