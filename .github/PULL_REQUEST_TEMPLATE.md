<!-- Thanks for contributing! Please read https://github.com/doctorlai/prompts/blob/main/CONTRIBUTING.md -->

## What does this pull request add or change?

<!-- For example: "Adds the rainy-cafe prompt to content/girl with two images." -->

## Checklist for new or changed prompts

<!-- Delete this section if the pull request changes no prompts or images. -->

- [ ] Each prompt is a `<name>.txt` file in a folder under `content/`, named with lowercase letters, digits and hyphens
- [ ] Each prompt has at least one image (`<name>.jpg`, or `<name>-1.jpg`, `<name>-2.jpg`, …), each at most 10 MB
- [ ] Each new prompt has a `<name>.json` file with a `title` and `tags`
- [ ] The images were generated from these prompts, and I have the right to share them
- [ ] Everything follows the [content guidelines](https://github.com/doctorlai/prompts/blob/main/CONTRIBUTING.md#content-guidelines): adults only, no nudity or explicit content, no real people

## Checklist for translations, code or docs

<!-- Delete this section if the pull request only adds prompts. -->

- [ ] `npm run check` passes (lint, unit tests with coverage, build and browser tests)
- [ ] New or changed behaviour has tests
- [ ] New interface texts are in `site/lang/en.json` and every other language file
- [ ] User-facing changes are noted under **Unreleased** in `CHANGELOG.md`
