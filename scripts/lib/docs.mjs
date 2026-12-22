/**
 * The documentation pages of the site, made from the repository's Markdown files so that there is
 * only one copy to maintain. The page around the text is renderDocPage in pages.mjs.
 */
import path from 'node:path';
import { Marked } from 'marked';

/** Folder with the images of the Markdown files, copied to the same path in dist/. */
export const DOC_IMAGES = 'docs/images';

/** The published files. Links to any other file of the repository lead to GitHub. */
export const DOCS = [
  {
    file: 'README.md',
    path: 'docs/',
    title: 'Guide',
    description:
      'How to search the gallery of AI image prompts, add your own prompts and images, and run, configure and deploy the site.',
    keywords: 'documentation, tutorial, AI image prompts, prompt gallery, search, GitHub Pages',
  },
  {
    file: 'CONTRIBUTING.md',
    path: 'docs/contributing/',
    title: 'Contributing',
    description:
      'How to contribute AI image prompts, images, translations and code: content guidelines, pull requests and automatic checks.',
    keywords: 'contributing, tutorial, AI image prompts, pull request, translation, guidelines',
  },
  {
    file: 'docs/ARCHITECTURE.md',
    path: 'docs/architecture/',
    title: 'Architecture',
    description:
      'How the build turns text files and images into a static prompt gallery, and how its web app works.',
    keywords: 'architecture, static site, build, web app, JavaScript, GitHub Pages',
  },
  {
    file: 'PRIVACY.md',
    path: 'privacy/',
    title: 'Privacy policy',
    description:
      'What the prompt gallery stores in your browser, how Google Analytics, Google AdSense and Disqus use cookies, and how to opt out.',
    keywords: 'privacy policy, cookies, Google AdSense, Google Analytics, Disqus, opt out',
  },
];

const BADGES = /<!-- badges:start[^]*?<!-- badges:end -->/g;
const isExternal = (href) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href);

/** The anchor GitHub gives a heading: "What `dist/` contains" -> "what-dist-contains". */
const anchor = (heading) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');

/**
 * Convert a Markdown file of the repository (trusted: its HTML is kept) to HTML for its page.
 * @param {string} markdown
 * @param {object} options
 * @param {string} options.file repository path of the file, which relative links start from
 * @param {string} options.root relative address of the site's root from the page, e.g. "../"
 * @param {{repository: string, branch: string}} options.site
 * @returns {string}
 */
export function renderMarkdown(markdown, { file, root, site }) {
  const inRepository = (target) => path.posix.join(path.posix.dirname(file), target);
  const resolveLink = (href) => {
    if (isExternal(href) || href.startsWith('#')) return href;
    const [target, hash] = href.split('#');
    const source = inRepository(target);
    const suffix = hash ? `#${hash}` : '';
    const page = DOCS.find((doc) => doc.file === source);
    if (page) return `${root}${page.path}${suffix}`;
    return site.repository && `${site.repository}/blob/${site.branch}/${source}${suffix}`;
  };
  const resolveImage = (src) => (isExternal(src) ? src : root + inRepository(src));

  const marked = new Marked({
    walkTokens(token) {
      if (token.type === 'link') token.href = resolveLink(token.href);
      if (token.type === 'image') token.href = resolveImage(token.href);
      if (token.type === 'html') {
        token.text = token.text.replace(/(<img\s[^>]*?src=")([^"]+)/g, (_, start, src) => {
          return start + resolveImage(src);
        });
      }
    },
    renderer: {
      heading({ tokens, depth, text }) {
        return `<h${depth} id="${anchor(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      // Without a repository address there is nothing to link other files to.
      link({ href, tokens }) {
        return href ? false : this.parser.parseInline(tokens);
      },
    },
  });
  return marked.parse(markdown.replace(BADGES, ''));
}
