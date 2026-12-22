/**
 * Everything the build writes besides the gallery app: a static page for every prompt (for
 * search engines, and for link previews in chat apps and social networks), head tags and a list
 * of every prompt (for browsers without JavaScript) for the gallery, the documentation pages,
 * 404.html, sitemap.xml, the Atom feed and the web app manifest. All functions are pure.
 *
 * A prompt page lives at p/<id>/, e.g. p/girl/12/ or p/girl/photo/12/ for a nested category.
 * Opened with "#open" (the links the gallery's Share button hands out) it forwards straight to
 * the prompt in the gallery; search engines and link previews ignore the "#", so they see the
 * page itself.
 */
import { LANGUAGE_NAMES, LANGUAGE_SHORT, categoryPath } from '../../site/src/catalog.js';
import { formatHash, promptPagePath } from '../../site/src/route.js';

/** Cards of the gallery's static list whose thumbnails load right away (as in the app). */
const EAGER_CARDS = 8;
/** Tags on each card of the gallery's static list (as in the app; prompt pages show them all). */
const CARD_TAGS = 3;
/** The gallery's keywords: this many of the most used tags. */
const HOME_KEYWORDS = 20;

/** Already-built markup, inserted as is by `markup`. */
class SafeMarkup {
  constructor(text) {
    this.text = text;
  }
}

export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );

const render = (value) => {
  if (value instanceof SafeMarkup) return value.text;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
};

/**
 * Template tag for HTML and XML: every interpolated value is escaped, unless it is markup built
 * with `markup` itself. Arrays are joined; null, undefined and false insert nothing.
 * @returns {SafeMarkup}
 */
export function markup(strings, ...values) {
  let text = strings[0];
  values.forEach((value, i) => {
    text += render(value) + strings[i + 1];
  });
  return new SafeMarkup(text);
}

/** JSON for inline <script> elements ("<" escaped so the text cannot close the element). */
const inlineJson = (value) => new SafeMarkup(JSON.stringify(value).replace(/</g, '\\u003c'));

/**
 * `text` on one line, shortened to `max` characters with "…".
 * @param {string} text
 */
export function summarize(text, max = 160) {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  if (chars.length <= max) return chars.join('');
  const start = chars.slice(0, max - 1).join('');
  return `${start.trimEnd()}…`;
}

const plural = (count, noun) => `${count} ${count === 1 ? noun : `${noun}s`}`;
const dates = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const newestFirst = (a, b) =>
  Date.parse(b.added) - Date.parse(a.added) || a.id.localeCompare(b.id, 'en', { numeric: true });

/** The absolute address of a site-relative path, or '' without a site address. */
const absolute = (site, relative) => (site.url ? new URL(relative, site.url).href : '');

// Same as site/index.html: apply the saved color theme before the first paint.
const THEME_SCRIPT = new SafeMarkup(
  "try{var t=JSON.parse(localStorage.getItem('prompts.theme'));" +
    "if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}",
);

const BRAND_MARK = new SafeMarkup(
  '<svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M12 2.5l2.3 6.4 6.4 2.3-6.4 2.3-2.3 6.4-2.3-6.4-6.4-2.3 6.4-2.3z" /></svg>',
);

const COFFEE_ICON = new SafeMarkup(
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />' +
    '<path d="M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16" /><path d="M8 2.5V5M12 2.5V5M4 21h12" /></svg>',
);

const COPY_SCRIPT = new SafeMarkup(`
      document.getElementById('copy-prompt').addEventListener('click', async (event) => {
        const button = event.currentTarget;
        const text = document.getElementById('prompt-text');
        try {
          await navigator.clipboard.writeText(text.textContent);
          button.textContent = 'Copied';
        } catch {
          getSelection().selectAllChildren(text);
          button.textContent = 'Selected: press Ctrl+C to copy';
        }
        setTimeout(() => (button.textContent = 'Copy prompt'), 2500);
      });`);

/** Metadata and optional scripts shared by the gallery and the prompt pages. */
function headTags({ site, type, title, description, url, image, imageAlt }) {
  return markup`
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="${site.title}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />${
      url
        ? markup`
    <link rel="canonical" href="${url}" />
    <meta property="og:url" content="${url}" />`
        : ''
    }${
      image
        ? markup`
    <meta property="og:image" content="${image.url}" />
    <meta property="og:image:width" content="${image.width}" />
    <meta property="og:image:height" content="${image.height}" />
    <meta property="og:image:alt" content="${imageAlt}" />`
        : ''
    }
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />${
      site.url
        ? markup`
    <link rel="alternate" type="application/atom+xml" title="${site.title}" href="${absolute(site, 'feed.xml')}" />`
        : ''
    }${
      site.analyticsEnabled
        ? markup`
    <script async src="https://doctorlai.github.io/ga.js"></script>`
        : ''
    }${
      site.adsenseEnabled
        ? markup`
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${site.adsenseClientId}" crossorigin="anonymous"></script>`
        : ''
    }`;
}

/** The footer of the prompt pages and the documentation. */
function siteFooter({ site, build, root }) {
  const commit =
    build?.commit && site.repository
      ? markup` (<a href="${site.repository}/commit/${build.sha ?? build.commit}">${build.commit}</a>)`
      : build?.commit
        ? ` (${build.commit})`
        : '';
  return markup`<footer class="site-footer">
      <span class="version">Version: ${build?.version ?? ''}${commit}</span>${
        site.repository
          ? markup`
      <a href="${site.repository}">Source on GitHub</a>`
          : ''
      }${
        site.buyMeACoffee
          ? markup`
      <a class="footer-coffee" href="${site.buyMeACoffee}">${COFFEE_ICON}Buy me a coffee</a>`
          : ''
      }
      <a href="${root}docs/">Docs</a>
      <a href="${root}privacy/">Privacy policy</a>
    </footer>`;
}

/**
 * Head tags for the gallery (site/index.html), with the most used tags as its keywords.
 * @param {object} options
 * @param {object} options.site
 * @param {{src: string, width: number, height: number} | null} [options.card] link preview
 * @param {{id: string, count: number}[]} [options.tags] index.tags: every tag, most used first
 * @returns {string}
 */
export function renderHomeHead({ site, card, tags = [] }) {
  const image = card && site.url ? { ...card, url: absolute(site, card.src) } : null;
  const keywords = tags.slice(0, HOME_KEYWORDS).map((tag) => tag.id);
  return markup`${
    keywords.length
      ? markup`
    <meta name="keywords" content="${keywords.join(', ')}" />`
      : ''
  }${headTags({
    site,
    type: 'website',
    title: site.title,
    description: site.description,
    url: site.url,
    image,
    imageAlt: site.title,
  })}`.text.trim();
}

/**
 * The static page of one prompt.
 * @param {object} options
 * @param {object} options.prompt an entry of index.prompts (with published images)
 * @param {object} options.index the whole data/index.json
 * @param {string} options.assetsDir the hashed folder with styles.css, e.g. "assets/1a2b3c"
 * @param {object} [options.previous] the newer prompt, if any
 * @param {object} [options.next] the older prompt, if any
 * @param {object[]} [options.related] similar prompts
 * @param {{src: string, width: number, height: number} | null} [options.card] link preview
 * @returns {string}
 */
export function renderPromptPage({ prompt, index, assetsDir, previous, next, related = [], card }) {
  const { site, build } = index;
  const path = promptPagePath(prompt.id);
  const root = '../'.repeat(path.split('/').length - 1);
  const app = `${root}${formatHash({ prompt: prompt.id })}`;
  const pageUrl = absolute(site, path);
  const description = summarize(prompt.text);
  const categoryTitle = (id) =>
    index.categories.find((c) => c.id === id)?.title ?? id.slice(id.lastIndexOf('/') + 1);
  // The category with the ones enclosing it, e.g. "Girl › Photography › Home".
  const categories = categoryPath(prompt.category).map(categoryTitle).join(' › ');
  const count = prompt.images.length;

  const structuredData = pageUrl
    ? markup`
    <script type="application/ld+json">
      ${inlineJson({
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: prompt.title,
        description,
        text: prompt.text,
        keywords: prompt.tags.join(', '),
        genre: categories,
        inLanguage: prompt.language,
        dateCreated: prompt.added,
        url: pageUrl,
        image: prompt.images.map((image) => absolute(site, image.display.src)),
        isPartOf: { '@type': 'WebSite', name: site.title, url: site.url },
      })}
    </script>`
    : '';

  const images = prompt.images.map(
    (image, i) => markup`
          <a href="${root}${image.src}"
            ><img
              src="${root}${image.display.src}"
              width="${image.display.width}"
              height="${image.display.height}"
              alt="${count > 1 ? `${prompt.title} (image ${i + 1} of ${count})` : prompt.title}"
              ${i === 0 ? '' : new SafeMarkup('loading="lazy" ')}decoding="async"
          /></a>`,
  );

  const meta = [
    markup`<span class="category-path">${categoryPath(prompt.category).map(
      (id, i) =>
        markup`${i ? markup`<span class="category-separator" aria-hidden="true">›</span>` : ''}<a href="${root}${formatHash({ category: id })}">${categoryTitle(id)}</a>`,
    )}</span>`,
    markup`<a href="${root}${formatHash({ lang: prompt.language })}" lang="${prompt.language}"
              >${LANGUAGE_NAMES[prompt.language] ?? prompt.language}</a
            >`,
    prompt.aspectRatio ? markup`<span>${prompt.aspectRatio}</span>` : '',
    markup`<span>${plural(count, 'image')}</span>`,
    prompt.model ? markup`<span>${prompt.model}</span>` : '',
    markup`<time datetime="${prompt.added}">Added ${dates.format(Date.parse(prompt.added))}</time>`,
  ];

  const pagerLink = (other, rel) => {
    if (!other) return markup`<span></span>`;
    const label = rel === 'prev' ? 'Newer' : 'Older';
    const arrow = markup`<span aria-hidden="true">${rel === 'prev' ? '←' : '→'}</span>`;
    const title = markup`<span class="pager-title">${other.title}</span>`;
    return markup`<a class="button" rel="${rel}" href="${root}${promptPagePath(other.id)}" title="${label}: ${other.title}"
          >${rel === 'prev' ? [arrow, title] : [title, arrow]}</a
        >`;
  };

  return markup`<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <script>
      // Links shared from the gallery end in "#open" (or "#open?image=2"): show the prompt there.
      if (/^#open([?]|$)/.test(location.hash)) {
        location.replace(${inlineJson(app)} + location.hash.slice(5));
      }
      ${THEME_SCRIPT}
    </script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${prompt.title} · ${site.title}</title>
    <meta name="description" content="${description}" />${
      prompt.tags.length
        ? markup`
    <meta name="keywords" content="${prompt.tags.join(', ')}" />`
        : ''
    }
    <meta name="color-scheme" content="dark light" />
    <meta name="theme-color" content="#0e1013" media="(prefers-color-scheme: dark)" />
    <meta name="theme-color" content="#f5f6f8" media="(prefers-color-scheme: light)" />
    <link rel="icon" href="${root}favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="${root}${assetsDir}/styles.css" />${headTags({
      site,
      type: 'article',
      title: prompt.title,
      description,
      url: pageUrl,
      image: card && site.url ? { ...card, url: absolute(site, card.src) } : null,
      imageAlt: prompt.title,
    })}
    <meta property="article:published_time" content="${prompt.added}" />
    <meta property="article:section" content="${categories}" />${prompt.tags.map(
      (tag) => markup`
    <meta property="article:tag" content="${tag}" />`,
    )}${structuredData}
  </head>
  <body class="prompt-page">
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="${root}">${BRAND_MARK}<span class="brand-name">${site.title}</span></a>
        <span class="spacer"></span>
        <a class="button primary" href="${app}">Open in the gallery</a>
      </div>
    </header>

    <main class="page">
      <article class="prompt-article">
        <div class="prompt-article-images">${
          images.length
            ? images
            : markup`
          <p class="prompt-article-empty">No image yet</p>`
        }
        </div>
        <div class="prompt-article-info">
          <p class="info-meta">
            ${meta}
          </p>
          <h1 class="info-title" dir="auto">${prompt.title}</h1>${
            prompt.tags.length
              ? markup`
          <ul class="tag-list">${prompt.tags.map(
            (tag) => markup`
            <li><a class="tag-link" href="${root}${formatHash({ tags: [tag] })}">#${tag}</a></li>`,
          )}
          </ul>`
              : ''
          }${
            prompt.notes
              ? markup`
          <p class="notes" dir="auto">${prompt.notes}</p>`
              : ''
          }
          <section class="prompt" aria-labelledby="prompt-heading">
            <div class="prompt-header">
              <h2 id="prompt-heading">Prompt</h2>
              <span class="prompt-chars">${plural([...prompt.text].length, 'character')}</span>
              <button class="button primary" type="button" id="copy-prompt">Copy prompt</button>
            </div>
            <div class="prompt-text" id="prompt-text" lang="${prompt.language}" dir="auto">${prompt.text}</div>
          </section>
          <div class="info-actions">
            <a class="button" href="${app}">Open in the gallery</a>${
              site.repository
                ? markup`
            <a class="button" href="${site.repository}/blob/${site.branch}/${prompt.path.split('/').map(encodeURIComponent).join('/')}">View on GitHub</a>`
                : ''
            }${
              prompt.source
                ? markup`
            <a class="button" href="${prompt.source}" rel="noopener">Prompt source</a>`
                : ''
            }
          </div>
        </div>
      </article>${
        related.length
          ? markup`

      <section class="related prompt-related" aria-labelledby="related-heading">
        <h2 id="related-heading">More like this</h2>
        <ul class="related-list">${related.map(
          (other) => markup`
          <li>
            <a class="related-link" href="${root}${promptPagePath(other.id)}"
              >${
                other.images[0]
                  ? markup`<img src="${root}${other.images[0].thumb.src}" width="${other.images[0].thumb.width}" height="${other.images[0].thumb.height}" alt="" loading="lazy" decoding="async" />`
                  : markup`<span class="related-placeholder"></span>`
              }<span class="related-title" dir="auto">${other.title}</span></a
            >
          </li>`,
        )}
        </ul>
      </section>`
          : ''
      }

      <nav class="prompt-pager" aria-label="More prompts">
        ${pagerLink(previous, 'prev')}
        <a class="button" href="${root}">All ${plural(index.prompts.length, 'prompt')}</a>
        ${pagerLink(next, 'next')}
      </nav>
    </main>

    ${siteFooter({ site, build, root })}
    <script>${COPY_SCRIPT}
    </script>
  </body>
</html>
`.text;
}

/**
 * A documentation page (see docs.mjs).
 * @param {object} options
 * @param {{path: string, title: string, description: string, keywords: string}} options.doc
 * @param {object[]} options.docs every documentation page, for the navigation
 * @param {string} options.html the text, converted by renderMarkdown
 * @param {string} options.root relative address of the site's root, e.g. "../"
 * @param {object} options.index the whole data/index.json
 * @param {string} options.assetsDir
 * @returns {string}
 */
export function renderDocPage({ doc, docs, html, root, index, assetsDir }) {
  const { site, build } = index;
  return markup`<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <script>
      ${THEME_SCRIPT}
    </script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${doc.title} · ${site.title}</title>
    <meta name="description" content="${doc.description}" />
    <meta name="keywords" content="${doc.keywords}" />
    <meta name="color-scheme" content="dark light" />
    <meta name="theme-color" content="#0e1013" media="(prefers-color-scheme: dark)" />
    <meta name="theme-color" content="#f5f6f8" media="(prefers-color-scheme: light)" />
    <link rel="icon" href="${root}favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="${root}${assetsDir}/styles.css" />${headTags({
      site,
      type: 'article',
      title: doc.title,
      description: doc.description,
      url: absolute(site, doc.path),
    })}
  </head>
  <body class="prompt-page">
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="${root}">${BRAND_MARK}<span class="brand-name">${site.title}</span></a>
        <span class="spacer"></span>
        <a class="button primary" href="${root}">Open the gallery</a>
      </div>
    </header>

    <main class="page doc">
      <nav class="doc-nav" aria-label="Documentation">${docs.map(
        (other) => markup`
        <a href="${root}${other.path}"${other === doc ? new SafeMarkup(' aria-current="page"') : ''}>${other.title}</a>`,
      )}
      </nav>
      <article>
${new SafeMarkup(html)}
      </article>
    </main>

    ${siteFooter({ site, build, root })}
  </body>
</html>
`.text;
}

/**
 * 404.html, which GitHub Pages shows for every missing address of the site. The old address of a
 * prompt that moved to another folder, such as "p/girl/12/", forwards to the prompt's new page
 * (see findMoved in catalog.js); any other address gets a link back to the gallery.
 * @param {{site: object, assetsDir: string}} options
 * @returns {string}
 */
export function renderNotFoundPage({ site, assetsDir }) {
  // Shown at the missing address, so relative links need the site's root folder as their base:
  // the path of `url` on the deployed site, or "/" where the site is served from the root.
  const sitePath = site.url ? new URL(site.url).pathname : '/';
  return markup`<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <script>
      ${THEME_SCRIPT}
      var base = document.createElement('base');
      base.href = location.pathname.indexOf(${inlineJson(sitePath)}) === 0 ? ${inlineJson(sitePath)} : '/';
      document.head.appendChild(base);
      // Added here rather than in the markup, where it would be fetched before the base is set.
      var styles = document.createElement('link');
      styles.rel = 'stylesheet';
      styles.href = ${inlineJson(`${assetsDir}/styles.css`)};
      document.head.appendChild(styles);
    </script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Page not found · ${site.title}</title>
    <meta name="color-scheme" content="dark light" />
    <link rel="icon" href="favicon.svg" type="image/svg+xml" />
  </head>
  <body class="prompt-page">
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="./">${BRAND_MARK}<span class="brand-name">${site.title}</span></a>
      </div>
    </header>

    <main class="page not-found">
      <h1>Page not found</h1>
      <p>This address does not exist. It may be mistyped, or the page may have moved.</p>
      <p><a class="button primary" href="./">Open the gallery</a></p>
    </main>
    <script type="module">
      try {
        const id = /^p\\/(.+?)\\/?$/.exec(
          decodeURIComponent(location.pathname.slice(new URL(document.baseURI).pathname.length)),
        )?.[1];
        if (id) {
          const { findMoved } = await import(${inlineJson(`./${assetsDir}/catalog.js`)});
          const { promptPagePath } = await import(${inlineJson(`./${assetsDir}/route.js`)});
          const { prompts } = await (await fetch('data/index.json')).json();
          const prompt = findMoved(prompts, id);
          if (prompt) location.replace(promptPagePath(prompt.id) + location.hash);
        }
      } catch {
        // Not a prompt that moved: stay on this page.
      }
    </script>
  </body>
</html>
`.text;
}

/**
 * sitemap.xml: the gallery, the documentation and every prompt page with its images. Needs the
 * site address.
 * @param {{site: object, prompts: object[], docs?: {path: string}[]}} options
 * @returns {string}
 */
export function renderSitemap({ site, prompts, docs = [] }) {
  const pages = prompts.map(
    (prompt) => markup`
  <url>
    <loc>${absolute(site, promptPagePath(prompt.id))}</loc>
    <lastmod>${prompt.added.slice(0, 10)}</lastmod>${prompt.images.map(
      (image) => markup`
    <image:image>
      <image:loc>${absolute(site, image.display.src)}</image:loc>
    </image:image>`,
    )}
  </url>`,
  );
  return markup`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${site.url}</loc>
  </url>${docs.map(
    (doc) => markup`
  <url>
    <loc>${absolute(site, doc.path)}</loc>
  </url>`,
  )}${pages}
</urlset>
`.text;
}

/**
 * The gallery's list of every prompt, for browsers without JavaScript and for search engines
 * that do not run it. The cards look like the app's and link to the prompt pages. It goes into
 * a <noscript> element, so browsers that run the app never load it.
 * @param {{prompts: object[]}} options in the gallery's order
 * @returns {string}
 */
export function renderPromptList({ prompts }) {
  const cards = prompts.map((prompt, i) => {
    const cover = prompt.images[0];
    return markup`
          <li class="card">
            <a class="card-link" href="${promptPagePath(prompt.id)}">
              <span class="card-media">${
                cover
                  ? markup`<img src="${cover.thumb.src}" width="${cover.thumb.width}" height="${cover.thumb.height}" alt="" ${i < EAGER_CARDS ? '' : markup`loading="lazy" `}decoding="async" />`
                  : markup`<span class="card-placeholder">No image</span>`
              }</span>
              <span class="card-body">
                <span class="card-title" dir="auto">${prompt.title}</span>
                <span class="card-snippet" lang="${prompt.language}" dir="auto">${summarize(prompt.text, 140)}</span>
                <span class="card-meta">
                  <span class="badge" title="${LANGUAGE_NAMES[prompt.language] ?? prompt.language}">${LANGUAGE_SHORT[prompt.language] ?? prompt.language}</span>${prompt.tags
                    .slice(0, CARD_TAGS)
                    .map(
                      (tag) => markup`
                  <span class="tag" dir="auto">#${tag}</span>`,
                    )}
                </span>
              </span>
            </a>
          </li>`;
  });
  return markup`<ol class="grid" aria-label="Prompts">${cards}
        </ol>`.text;
}

/**
 * feed.xml: an Atom feed of the newest prompts, each with its image and text. Needs the site
 * address.
 * @param {{site: object, prompts: object[], limit?: number}} options
 * @returns {string}
 */
export function renderFeed({ site, prompts, limit = 50 }) {
  const newest = [...prompts].sort(newestFirst).slice(0, limit);
  const entries = newest.map((prompt) => {
    const url = absolute(site, promptPagePath(prompt.id));
    const image = prompt.images[0];
    // type="html": the entry's HTML is escaped once more as XML text.
    const content = markup`${
      image
        ? markup`<p><img src="${absolute(site, image.display.src)}" width="${image.display.width}" height="${image.display.height}" alt="${prompt.title}"></p>`
        : ''
    }${prompt.notes ? markup`<p><em>${prompt.notes}</em></p>` : ''}<p>${prompt.text
      .split('\n')
      .map((line, i) => markup`${i ? new SafeMarkup('<br>') : ''}${line}`)}</p>`;
    return markup`
  <entry>
    <title>${prompt.title}</title>
    <link href="${url}" />
    <id>${url}</id>
    <published>${prompt.added}</published>
    <updated>${prompt.added}</updated>${prompt.tags.map(
      (tag) => markup`
    <category term="${tag}" />`,
    )}
    <summary>${summarize(prompt.text, 300)}</summary>
    <content type="html">${content.text}</content>
  </entry>`;
  });
  return markup`<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${site.title}</title>
  <subtitle>${site.description}</subtitle>
  <link href="${absolute(site, 'feed.xml')}" rel="self" />
  <link href="${site.url}" />
  <id>${site.url}</id>
  <updated>${newest[0]?.added ?? new Date(0).toISOString()}</updated>
  <author>
    <name>${site.title}</name>
  </author>
  <icon>${absolute(site, 'icons/icon-192.png')}</icon>${entries}
</feed>
`.text;
}

/**
 * manifest.webmanifest: lets browsers install the gallery as an app.
 * @param {{site: object}} options
 * @returns {string}
 */
export function renderManifest({ site }) {
  return `${JSON.stringify(
    {
      id: './',
      name: site.title,
      short_name: [...site.title].slice(0, 12).join(''),
      description: site.description,
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#0e1013',
      theme_color: '#0e1013',
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        {
          src: 'icons/icon-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
        { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      ],
    },
    null,
    2,
  )}\n`;
}
