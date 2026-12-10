# Privacy

**In short:** the site itself has no cookies, analytics, ads or accounts. Your settings are stored
in your browser. The comments are provided by
[Disqus](https://disqus.com/), a third-party service that may set cookies, track visits and show
ads, as described below.

## What the site stores in your browser

The site saves three settings in your browser's local storage. All keys
start with `prompts.`, so they never mix with other sites hosted under the same address:

| Key                 | Contents                                    | Saved when                   |
| ------------------- | ------------------------------------------- | ---------------------------- |
| `prompts.favorites` | The IDs of the prompts you marked with ♡    | You add or remove a favorite |
| `prompts.locale`    | The interface language you chose, e.g. `de` | You pick a language          |
| `prompts.theme`     | `auto`, `light` or `dark`                   | You switch the theme         |

When a comment thread loads, the site supplies your selected interface language to Disqus so
the comments use the same language. To delete the saved settings, clear the site data in your
browser settings; private windows forget them when they are closed.

## What the site loads

From its own address: the page, its scripts and styles, the translations, the prompt index and
the images. It uses no third-party fonts or analytics, and the **Buy me a coffee** button is a
plain link, not a Buy Me a Coffee widget. The page of each prompt (addresses with `/p/`) loads
only its styles and images, and nothing from Disqus.

From Disqus, for the comments:

- **Comment counts**: once the gallery is shown, the site loads Disqus' `count.js` from
  `ai-prompts-1.disqus.com`, which asks Disqus how many comments each prompt has.
- **Comment threads**: when you open a prompt and scroll to its comments, the site loads Disqus'
  `embed.js`, which shows the thread in a frame from disqus.com.

When these load, Disqus receives your IP address, browser details and the address of the
prompt you are viewing. Disqus may set cookies, use trackers and show ads (including
personalised ones) under its own [privacy policy](https://disqus.com/privacy-policy) and
[terms](https://help.disqus.com/en/articles/1717102-terms-of-service); the comment frame has
links to manage your Disqus privacy settings, including **Do Not Sell My Data**. What you post
in a comment, and the Disqus account you use, are public and stored by Disqus.

The site works the same without Disqus. If your browser or a content blocker blocks
disqus.com, the comments are replaced by a short message and nothing else changes.

## Clipboard and sharing

The site writes to your clipboard only when you copy a prompt or a link, and never reads it.
**Share** opens your device's share sheet; what you share, and with whom, is up to you. Shared
links point to the prompt's own page. When you post one, the chat app or social network may load
that page and its preview image from the site to show a preview; the address contains only the
prompt (and image) you shared.

## Hosting

The site is hosted on [GitHub Pages](https://pages.github.com/). Like any web host, GitHub
receives your IP address and the usual request details when you visit, and may keep them in its
logs; see the [GitHub General Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement).
Links such as **View on GitHub** and **Buy me a coffee** lead to github.com and
buymeacoffee.com, which have their own privacy policies.

## Contributions

Everything in the repository is public, including contributed prompts and images and the git
history of each contribution (with the name and email address of its commits).

## Changes

Changes to this policy are noted in the [changelog](CHANGELOG.md). For questions, open an
[issue](https://github.com/doctorlai/prompts/issues).
