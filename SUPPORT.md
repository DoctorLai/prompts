# Support

## Using the site

- Press **?** (or the **?** button) on the site for the keyboard shortcuts and search tips.
- The [README](README.md) describes every feature and the search syntax, and
  [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) how the site is built.

## Questions, problems and ideas

Please search the [existing issues](https://github.com/doctorlai/prompts/issues) first, then open
a new one:

- **Something does not work:** a [bug report](https://github.com/doctorlai/prompts/issues/new?template=bug_report.yml).
  Include the page address and the version shown at the bottom of the page.
- **An idea or a missing feature:** a [feature request](https://github.com/doctorlai/prompts/issues/new?template=feature_request.yml).
- **A prompt or image that breaks the rules:** [report it](https://github.com/doctorlai/prompts/issues/new?template=content_report.yml).
- **A security problem:** please report it privately as described in [SECURITY.md](SECURITY.md).

This project is maintained in spare time, so there is no guaranteed response time, but every
issue is read.

## Contributing

New prompts, images, translations and fixes are added with pull requests. [CONTRIBUTING.md](CONTRIBUTING.md)
explains how, including how to do it entirely in the browser.

## Common problems

| Problem                                                                    | Solution                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Could not load the prompt index" after opening `dist/index.html` directly | Browsers block `file://` pages from loading data. Run `npm start` and open <http://localhost:8080>.                                                                                                                                    |
| `npm run test:e2e` cannot find a browser                                   | Run `npm run test:e2e:install` once.                                                                                                                                                                                                   |
| The build warns about a shallow clone, or "added" dates look wrong         | The dates come from git history. Fetch it with `git fetch --unshallow` (in CI: `fetch-depth: 0`), or set `date` in the prompt's metadata.                                                                                              |
| Favorites, language or theme are gone                                      | They are stored in your browser only. Clearing the site data, another browser or a private window starts empty ([details](PRIVACY.md)).                                                                                                |
| Comments do not appear, or "Comments could not be loaded"                  | Comments come from Disqus, which content blockers often block. Allow `disqus.com` for this site, or try another browser.                                                                                                               |
| A shared link shows no preview, or an old one                              | Previews come from the prompt's page (`…/p/<category>/<name>/`, what **Share** hands out). Apps keep previews for a while; tools such as Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) fetch them again. |
| An old link to a prompt is "not found", or a favorite is gone              | The prompt was moved to another folder or renamed, which changes its address: old links and favorites no longer find it. Search for it by its title.                                                                                   |
| The site shows an old version after a deployment                           | GitHub Pages caches pages for a few minutes. Reload the page; the version at the bottom shows which build you see.                                                                                                                     |
