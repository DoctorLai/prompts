# Security policy

## Supported versions

Only the latest version is supported: the `main` branch and the site deployed from it at
<https://doctorlai.github.io/prompts/>. The site shows its version at the bottom of the page.

## Reporting a vulnerability

Please do not report security problems in public issues or pull requests. Report them privately
on GitHub instead: [**Report a vulnerability**](https://github.com/doctorlai/prompts/security/advisories/new)
(the repository's **Security** tab → **Report a vulnerability**).

Please include what you found, how to reproduce it (for example a URL or a small proof of
concept) and what an attacker could do with it. You should get a first answer within 7 days.
When the problem is fixed, the advisory is published with credit to you, unless you prefer to
stay anonymous.

## Scope

In scope:

- **The website**, for example script injection (XSS) through prompt texts, metadata, file names,
  translations or the URL, or anything else that runs code or leaks data in a visitor's browser.
- **The build and the scripts** in `scripts/`, for example content that makes the build write
  outside its output folder or run commands.
- **The GitHub Actions workflows**, for example a pull request that can run code with write
  access or read secrets.

Out of scope:

- Prompts or images that break the [content guidelines](CONTRIBUTING.md#content-guidelines):
  please use the **Report a prompt or image** issue form.
- Vulnerabilities in dependencies that cannot be exploited through this project. Dependabot keeps
  the dependencies up to date.
- Problems with GitHub Pages or GitHub itself: please report those to
  [GitHub](https://bounty.github.com/).
- Problems inside Disqus, which provides the comments: please report those to
  [Disqus](https://disqus.com/). How this site loads Disqus is in scope.
- Problems inside Google Analytics or Google AdSense: please report those to
  [Google](https://bughunters.google.com/). How this site loads them is in scope.

## How the project limits risk

- The site is static: no server, no accounts and no runtime dependencies. The app inserts all
  text as text, never as HTML. The build escapes every value it writes into the prompt pages, the
  sitemap and the feed, and accepts only `https://` addresses for the links in
  `site.config.json` and `http(s)://` ones for a prompt's `source`.
- The build uses fixed script addresses for the Google Analytics loader and AdSense, and checks
  that the AdSense client ID is `ca-pub-` followed by 16 digits. Disqus script addresses use the
  shortname in `site.config.json`, which the build only accepts as letters, digits, `-` and `_`,
  so they always point to a `disqus.com` site.
- The build refuses output folders that overlap the repository or its sources.
- Workflows run with the fewest permissions they need. Pull requests from forks get a read-only
  token, and the workflow that comments on them never checks out or runs their code.
