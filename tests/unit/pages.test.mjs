// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
import assert from 'node:assert/strict';
import { describe, it, vi } from 'vitest';
import {
  markup,
  renderDocPage,
  renderFeed,
  renderHomeHead,
  renderManifest,
  renderNotFoundPage,
  renderPromptList,
  renderPromptPage,
  renderSitemap,
  summarize,
} from '../../scripts/lib/pages.mjs';

const image = (name) => ({
  file: `${name}.png`,
  label: '1',
  width: 900,
  height: 1200,
  bytes: 1,
  src: `media/girl/${name}.png`,
  thumb: { src: `media/thumbs/${name}.webp`, width: 600, height: 800 },
  display: { src: `media/display/${name}.webp`, width: 900, height: 1200 },
});

const prompt = (id, extra = {}) => ({
  id,
  category: 'girl',
  slug: id.split('/')[1],
  title: `Title of ${id}`,
  text: 'Line one\nLine <two> & "three"',
  tags: ['night'],
  notes: null,
  model: null,
  source: null,
  language: 'en',
  aspectRatio: '3:4',
  added: '2026-01-02T03:04:05.000Z',
  path: `content/${id}.txt`,
  images: [image(id.replace('/', '-'))],
  ...extra,
});

const SITE = {
  title: 'Prompts',
  description: 'All the prompts',
  url: 'https://example.com/prompts/',
  repository: 'https://github.com/o/r',
  branch: 'main',
  buyMeACoffee: 'https://buymeacoffee.com/x',
  disqus: '',
};

const indexOf = (prompts, site = {}) => ({
  site: { ...SITE, ...site },
  build: { version: '2026-01-03', commit: 'abc1234', sha: 'abc1234def' },
  categories: [{ id: 'girl', title: 'Girl', description: '', count: prompts.length }],
  prompts,
});

const CARD = { src: 'media/cards/girl-01.jpg', width: 1200, height: 630 };
const parse = (text, type = 'text/html') => new DOMParser().parseFromString(text, type);
const meta = (document, property) =>
  document.querySelector(`meta[property="${property}"], meta[name="${property}"]`)?.content;

describe('markup', () => {
  it('escapes every value except nested markup', () => {
    const name = '<b>"Tom" & \'Jerry\'</b>';
    const list = ['a', null, false, markup`<i>${'<x>'}</i>`];
    assert.equal(
      markup`<p title="${name}">${list}</p>`.text,
      '<p title="&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;">a<i>&lt;x&gt;</i></p>',
    );
  });

  it('summarizes text on one line', () => {
    assert.equal(summarize('  one\n\ntwo  '), 'one two');
    assert.equal(summarize('😀'.repeat(200), 5), '😀😀😀😀…');
  });
});

describe('renderPromptPage', () => {
  const first = prompt('girl/01', { tags: ['night', 'kitchen'], notes: 'Fill in 【name】.' });
  const second = prompt('girl/02');
  const third = prompt('girl/03');
  const page = (options = {}) =>
    parse(
      renderPromptPage({
        prompt: first,
        index: indexOf([first, second, third]),
        assetsDir: 'assets/abc123',
        previous: second,
        next: third,
        related: [third],
        card: CARD,
        ...options,
      }),
    );

  it('shows the prompt and links back to the gallery', () => {
    const document = page();
    assert.equal(document.title, 'Title of girl/01 · Prompts');
    assert.equal(document.querySelector('h1').textContent, first.title);
    assert.equal(document.querySelector('#prompt-text').textContent, first.text);
    assert.equal(document.querySelector('.notes').textContent, first.notes);
    const href = (selector) => document.querySelector(selector).getAttribute('href');
    assert.equal(href('link[rel="stylesheet"]'), '../../../assets/abc123/styles.css');
    assert.equal(href('.header-inner .button'), '../../../#/prompt/girl/01');
    assert.equal(href('.tag-link'), '../../../#/?tags=night');
    assert.equal(href('a[rel="prev"]'), '../../../p/girl/02/');
    assert.equal(href('a[rel="next"]'), '../../../p/girl/03/');
    assert.equal(href('.related-link'), '../../../p/girl/03/');
    assert.equal(
      document.querySelector('.prompt-article-images img').getAttribute('src'),
      '../../../media/display/girl-01.webp',
    );
    // The head script forwards "#open" links to the prompt in the gallery.
    const forward = (hash) => {
      const replace = vi.fn();
      new Function('location', document.querySelector('head script').textContent)({
        hash,
        replace,
      });
      return replace.mock.calls.map(([url]) => url);
    };
    assert.deepEqual(forward('#open'), ['../../../#/prompt/girl/01']);
    assert.deepEqual(forward('#open?image=2'), ['../../../#/prompt/girl/01?image=2']);
    assert.deepEqual(forward(''), []);
    assert.deepEqual(forward('#opened'), []);
  });

  it('has link-preview tags and structured data with absolute addresses', () => {
    const document = page();
    const url = 'https://example.com/prompts/p/girl/01/';
    assert.equal(document.querySelector('link[rel="canonical"]').getAttribute('href'), url);
    assert.equal(meta(document, 'og:url'), url);
    assert.equal(meta(document, 'og:image'), 'https://example.com/prompts/media/cards/girl-01.jpg');
    assert.equal(meta(document, 'twitter:card'), 'summary_large_image');
    assert.equal(meta(document, 'description'), 'Line one Line <two> & "three"');
    const data = JSON.parse(
      document.querySelector('script[type="application/ld+json"]').textContent,
    );
    assert.deepEqual(
      [data['@type'], data.name, data.url, data.text],
      ['CreativeWork', first.title, url, first.text],
    );
    assert.deepEqual(
      [data.description, data.keywords, data.genre],
      ['Line one Line <two> & "three"', 'night, kitchen', 'Girl'],
    );
  });

  it('gives search engines the tags as keywords and article tags', () => {
    const document = page();
    assert.equal(meta(document, 'keywords'), 'night, kitchen');
    assert.equal(meta(document, 'article:published_time'), first.added);
    assert.equal(meta(document, 'article:section'), 'Girl');
    assert.deepEqual(
      [...document.querySelectorAll('meta[property="article:tag"]')].map((tag) => tag.content),
      ['night', 'kitchen'],
    );
  });

  it('cannot be broken by prompt content', () => {
    const evil = prompt('girl/evil', {
      title: '<img src=x onerror="alert(1)">',
      text: '</script><script>alert(2)</script>',
      tags: ['"><b>tag'],
    });
    const document = parse(
      renderPromptPage({ prompt: evil, index: indexOf([evil]), assetsDir: 'assets/x', card: CARD }),
    );
    assert.equal(document.querySelectorAll('img[onerror], b').length, 0);
    assert.equal(document.querySelector('h1').textContent, evil.title);
    assert.equal(document.querySelector('#prompt-text').textContent, evil.text);
    const data = document.querySelector('script[type="application/ld+json"]').textContent;
    assert.equal(JSON.parse(data).text, evil.text);
    assert.doesNotMatch(data, /<\/script/i);
  });

  it('leaves out absolute addresses without a site address', () => {
    const document = parse(
      renderPromptPage({
        prompt: first,
        index: indexOf([first], { url: '', repository: '' }),
        assetsDir: 'assets/x',
        card: CARD,
      }),
    );
    assert.equal(document.querySelector('link[rel="canonical"]'), null);
    assert.equal(meta(document, 'og:image'), undefined);
    assert.equal(meta(document, 'twitter:card'), 'summary');
    assert.equal(document.querySelector('script[type="application/ld+json"]'), null);
    assert.equal(document.querySelector('a[href*="github.com"]'), null);
  });

  it('links each folder of a nested category', () => {
    const nested = prompt('girl/photo/03', { category: 'girl/photo', slug: '03' });
    const index = {
      ...indexOf([nested]),
      categories: [
        { id: 'girl', parent: null, title: 'Girl', description: '', count: 1 },
        { id: 'girl/photo', parent: 'girl', title: 'Photography', description: '', count: 1 },
      ],
    };
    const document = parse(renderPromptPage({ prompt: nested, index, assetsDir: 'assets/x' }));
    assert.deepEqual(
      [...document.querySelectorAll('.category-path a')].map((link) => [
        link.textContent,
        link.getAttribute('href'),
      ]),
      [
        ['Girl', '../../../../#/?category=girl'],
        ['Photography', '../../../../#/?category=girl%2Fphoto'],
      ],
    );
  });
});

describe('renderNotFoundPage', () => {
  const page = parse(renderNotFoundPage({ site: SITE, assetsDir: 'assets/abc123' }));
  /** Run the head script at `pathname`: what it adds to the head, with the URLs it gives them. */
  const headAt = (pathname) => {
    const added = [];
    const document = {
      createElement: (tag) => ({ tag }),
      head: { appendChild: (element) => added.push(`${element.tag} ${element.href}`) },
    };
    new Function('location', 'document', page.querySelector('head script').textContent)(
      { pathname },
      document,
    );
    return added;
  };

  it('resolves its links from the root of the site, wherever it is shown', () => {
    const styles = 'link assets/abc123/styles.css';
    assert.deepEqual(headAt('/prompts/p/girl/12/'), ['base /prompts/', styles]);
    // A copy of the site served from the root, such as npm start.
    assert.deepEqual(headAt('/p/girl/12/'), ['base /', styles]);
  });

  it('is left out of search engines and links back to the gallery', () => {
    assert.equal(page.title, 'Page not found · Prompts');
    assert.equal(meta(page, 'robots'), 'noindex');
    assert.equal(page.querySelector('main a').getAttribute('href'), './');
  });
});

describe('renderHomeHead', () => {
  it('describes the gallery for link previews', () => {
    const document = parse(`<head>${renderHomeHead({ site: SITE, card: CARD })}</head>`);
    assert.equal(meta(document, 'og:url'), SITE.url);
    assert.equal(meta(document, 'og:image'), 'https://example.com/prompts/media/cards/girl-01.jpg');
    const feed = document.querySelector('link[type="application/atom+xml"]');
    assert.equal(feed.getAttribute('href'), 'https://example.com/prompts/feed.xml');
    const bare = parse(
      `<head>${renderHomeHead({ site: { ...SITE, url: '' }, card: CARD })}</head>`,
    );
    assert.equal(meta(bare, 'og:image'), undefined);
    assert.equal(bare.querySelector('link[type="application/atom+xml"]'), null);
  });

  it('gives the 20 most used tags as keywords', () => {
    const ids = ['candid', '抓拍', ...Array.from({ length: 20 }, (_, i) => `tag-${i}`)];
    const tags = ids.map((id, i) => ({ id, count: ids.length - i }));
    const document = parse(`<head>${renderHomeHead({ site: SITE, tags })}</head>`);
    assert.equal(meta(document, 'keywords'), ids.slice(0, 20).join(', '));
    const untagged = parse(`<head>${renderHomeHead({ site: SITE })}</head>`);
    assert.equal(meta(untagged, 'keywords'), undefined);
  });
});

describe('renderDocPage', () => {
  it('describes the page and marks it in the navigation', () => {
    const docs = [
      { path: 'docs/', title: 'Guide', description: 'How to', keywords: 'tutorial' },
      { path: 'privacy/', title: 'Privacy policy', description: 'Cookies', keywords: 'opt out' },
    ];
    const document = parse(
      renderDocPage({
        doc: docs[1],
        docs,
        html: '<h1>Privacy</h1>',
        root: '../',
        index: indexOf([]),
        assetsDir: 'assets/x',
      }),
    );
    assert.equal(document.title, 'Privacy policy · Prompts');
    assert.equal(meta(document, 'description'), 'Cookies');
    assert.equal(meta(document, 'keywords'), 'opt out');
    assert.equal(
      document.querySelector('link[rel="canonical"]').getAttribute('href'),
      'https://example.com/prompts/privacy/',
    );
    assert.equal(document.querySelector('h1').textContent, 'Privacy');
    const current = document.querySelector('.doc-nav [aria-current="page"]');
    assert.equal(current.getAttribute('href'), '../privacy/');
  });
});

describe('Google scripts', () => {
  const analytics = 'https://doctorlai.github.io/ga.js';
  const adsenseClientId = 'ca-pub-1234567890123456';
  const adsense = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClientId}`;

  it.each([
    [{}, []],
    [{ analyticsEnabled: true, adsenseEnabled: false }, [analytics]],
    [{ analyticsEnabled: false, adsenseEnabled: true }, [adsense]],
    [{ analyticsEnabled: true, adsenseEnabled: true }, [analytics, adsense]],
  ])('loads only the enabled scripts on every page type: %j', (settings, expected) => {
    const item = prompt('girl/01');
    const index = indexOf([item], { ...settings, adsenseClientId });
    const home = parse(`<head>${renderHomeHead({ site: index.site })}</head>`);
    const page = parse(renderPromptPage({ prompt: item, index, assetsDir: 'assets/x' }));
    const doc = parse(
      renderDocPage({ doc: {}, docs: [], html: '', root: '../', index, assetsDir: 'assets/x' }),
    );
    for (const document of [home, page, doc]) {
      const scripts = [...document.head.querySelectorAll('script[src]')];
      const sources = scripts.map((script) => script.src);
      assert.deepEqual(sources, expected);
      for (const script of scripts) {
        assert.ok(script.hasAttribute('async'));
        if (script.src === adsense) assert.equal(script.getAttribute('crossorigin'), 'anonymous');
      }
    }
  });
});

describe('renderPromptList', () => {
  it('links every prompt to its page, with its title, summary and first tags', () => {
    const items = [
      prompt('girl/01', { tags: ['night', '抓拍', 'candid', 'home'] }),
      prompt('girl/02', { images: [] }),
    ];
    const list = parse(renderPromptList({ prompts: items }));
    const cards = [...list.querySelectorAll('li.card')];
    assert.deepEqual(
      cards.map((card) => card.querySelector('a').getAttribute('href')),
      ['p/girl/01/', 'p/girl/02/'],
    );
    const [first, second] = cards;
    assert.equal(first.querySelector('.card-title').textContent, 'Title of girl/01');
    assert.equal(first.querySelector('.card-snippet').textContent, 'Line one Line <two> & "three"');
    assert.deepEqual(
      [...first.querySelectorAll('.tag')].map((tag) => tag.textContent),
      ['#night', '#抓拍', '#candid'],
    );
    assert.equal(first.querySelector('img').getAttribute('src'), 'media/thumbs/girl-01.webp');
    assert.equal(second.querySelector('.card-placeholder').textContent, 'No image');
  });

  it('cannot close the <noscript> element it goes into', () => {
    const evil = prompt('girl/evil', { title: '</noscript><img src=x onerror=alert(1)>' });
    const html = renderPromptList({ prompts: [evil] });
    assert.doesNotMatch(html, /<\/noscript|<img src=x/);
  });
});

describe('renderSitemap', () => {
  it('lists the gallery and every prompt page', () => {
    const prompts = [prompt('girl/01'), prompt('girl/深夜 & co')];
    const xml = renderSitemap({ site: SITE, prompts });
    const sitemap = parse(xml, 'application/xml');
    const locations = [...sitemap.getElementsByTagName('loc')];
    assert.deepEqual(
      locations.map((loc) => loc.textContent),
      [
        'https://example.com/prompts/',
        'https://example.com/prompts/p/girl/01/',
        'https://example.com/prompts/p/girl/%E6%B7%B1%E5%A4%9C%20%26%20co/',
      ],
    );
    assert.match(xml, /<lastmod>2026-01-02<\/lastmod>/);
    // With the images of each page, so that image search finds them.
    assert.deepEqual(
      [...sitemap.getElementsByTagName('image:loc')].map((loc) => loc.textContent),
      [
        'https://example.com/prompts/media/display/girl-01.webp',
        'https://example.com/prompts/media/display/girl-%E6%B7%B1%E5%A4%9C%20&%20co.webp',
      ],
    );
  });
});

describe('renderFeed', () => {
  it('lists the newest prompts with their image and text', () => {
    const prompts = [
      prompt('girl/old', { added: '2025-01-01T00:00:00.000Z' }),
      prompt('girl/new', { added: '2026-06-01T00:00:00.000Z', tags: ['a', 'b'] }),
      prompt('girl/mid', { added: '2026-01-01T00:00:00.000Z', images: [] }),
    ];
    const xml = renderFeed({ site: SITE, prompts, limit: 2 });
    const feed = parse(xml, 'application/xml');
    const entries = [...feed.querySelectorAll('entry')];
    assert.deepEqual(
      entries.map((entry) => entry.querySelector('id').textContent),
      ['https://example.com/prompts/p/girl/new/', 'https://example.com/prompts/p/girl/mid/'],
    );
    assert.equal(feed.querySelector('updated').textContent, '2026-06-01T00:00:00.000Z');
    assert.deepEqual(
      [...entries[0].querySelectorAll('category')].map((category) => category.getAttribute('term')),
      ['a', 'b'],
    );
    const content = parse(entries[0].querySelector('content').textContent);
    assert.equal(
      content.querySelector('img').getAttribute('src'),
      'https://example.com/prompts/media/display/girl-new.webp',
    );
    assert.equal(content.querySelectorAll('br').length, 1);
    assert.equal(content.body.textContent, 'Line oneLine <two> & "three"');
  });
});

describe('renderManifest', () => {
  it('describes an installable app', () => {
    const manifest = JSON.parse(
      renderManifest({ site: { ...SITE, title: 'A very long gallery name' } }),
    );
    assert.equal(manifest.name, 'A very long gallery name');
    assert.equal(manifest.short_name, 'A very long ');
    assert.deepEqual(
      [manifest.start_url, manifest.scope, manifest.display],
      ['./', './', 'standalone'],
    );
    const sizes = manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`);
    assert.deepEqual(sizes, ['192x192 any', '512x512 any', '512x512 maskable', 'any any']);
  });
});
