import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { categoryPath, createCatalog } from '../../site/src/catalog.js';
import { defaultState } from '../../site/src/route.js';
import { createNormalizer } from '../../site/src/search.js';
import { loadChineseMaps, subsetForCorpus } from './chinese.mjs';
import { naturalCompare, scanContent } from './content.mjs';
import { Diagnostics } from './diagnostics.mjs';
import { DOCS, DOC_IMAGES, renderMarkdown } from './docs.mjs';
import { readGitDates, readGitVersion } from './git.mjs';
import {
  createAppIcons,
  createCollage,
  createDerivatives,
  createSocialCard,
  mapLimit,
  readImageInfo,
} from './images.mjs';
import { defaultTitle, detectLanguage, extractAspectRatio } from './metadata.mjs';
import {
  escapeHtml,
  renderDocPage,
  renderFeed,
  renderHomeHead,
  renderManifest,
  renderNotFoundPage,
  renderPromptList,
  renderPromptPage,
  renderSitemap,
} from './pages.mjs';

/** Bump when the shape of data/index.json changes incompatibly. */
export const INDEX_VERSION = 1;
const IMAGE_CONCURRENCY = 4;
/** How many of the newest prompts make up the gallery's link preview. */
const COLLAGE_SIZE = 5;
const DEFAULT_CONFIG = {
  title: 'Prompts',
  description: '',
  repository: '',
  branch: 'main',
  url: '',
  buyMeACoffee: '',
  disqus: '',
  analyticsEnabled: false,
  adsenseEnabled: false,
  adsenseClientId: '',
};

/** Disqus shortnames are letters, digits, "-" and "_"; they become part of a script address. */
const DISQUS_SHORTNAME = /^[a-z0-9_-]{1,64}$/i;
const ADSENSE_CLIENT_ID = /^ca-pub-\d{16}$/;

const isHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const toPosix = (p) => p.split(path.sep).join('/');
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
const sha256 = (...parts) => {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part).update('\0');
  return hash.digest('hex');
};

async function readConfig(root, diagnostics) {
  const file = path.join(root, 'site.config.json');
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'));
    const config = { ...DEFAULT_CONFIG };
    for (const [key, defaultValue] of Object.entries(DEFAULT_CONFIG)) {
      const value = data[key];
      if (value === undefined) continue;
      if (typeof value !== typeof defaultValue) {
        diagnostics.error(`"${key}" must be a ${typeof defaultValue}`, 'site.config.json');
      } else {
        config[key] = typeof value === 'string' ? value.trim() : value;
      }
    }
    config.repository = config.repository.replace(/\/+$/, '');
    // Used as links on every page, so only allow web addresses (no javascript: URLs).
    for (const key of ['repository', 'buyMeACoffee']) {
      if (config[key] && !isHttpsUrl(config[key])) {
        diagnostics.error(`"${key}" must be an https:// address`, 'site.config.json');
        config[key] = '';
      }
    }
    // The public address of the site: comment threads link to "<url>#!/prompt/<id>".
    if (config.url && (!isHttpsUrl(config.url) || /[?#]/.test(config.url))) {
      diagnostics.error('"url" must be an https:// address without "?" or "#"', 'site.config.json');
      config.url = '';
    }
    if (config.url && !config.url.endsWith('/')) config.url += '/';
    if (config.disqus && !DISQUS_SHORTNAME.test(config.disqus)) {
      diagnostics.error(
        '"disqus" must be a Disqus shortname: letters, digits, "-" and "_"',
        'site.config.json',
      );
      config.disqus = '';
    }
    if (
      (config.adsenseEnabled || config.adsenseClientId) &&
      !ADSENSE_CLIENT_ID.test(config.adsenseClientId)
    ) {
      diagnostics.error(
        '"adsenseClientId" must be "ca-pub-" followed by 16 digits',
        'site.config.json',
      );
    }
    return config;
  } catch (error) {
    if (error.code !== 'ENOENT')
      diagnostics.error(`Invalid JSON: ${error.message}`, 'site.config.json');
    return { ...DEFAULT_CONFIG };
  }
}

function countValues(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || naturalCompare(a.id, b.id));
}

/**
 * The categories of the index, in the order of `scanContent`. `count` includes the prompts in
 * sub-folders, as the gallery's category filter does.
 * @param {import('./content.mjs').Category[]} categories
 */
function describeCategories(categories) {
  const counts = new Map();
  for (const { id, prompts } of categories) {
    for (const enclosing of categoryPath(id)) {
      counts.set(enclosing, (counts.get(enclosing) ?? 0) + prompts.length);
    }
  }
  return categories.map(({ id, parent, title, description }) => ({
    id,
    parent,
    title,
    description,
    count: counts.get(id),
  }));
}

const isWithin = (child, parent) => {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/** Successful builds replace the output folder: refuse anything overlapping the sources. */
export function assertSafeOutDir(outDir, { root, sources }) {
  if (isWithin(root, outDir)) {
    throw new Error(`Refusing to build into ${outDir}: it contains the repository`);
  }
  for (const dir of sources) {
    if (isWithin(dir, outDir) || isWithin(outDir, dir)) {
      throw new Error(`Refusing to build into ${outDir}: it overlaps ${dir}`);
    }
  }
}

async function makeDateLookup(root, diagnostics) {
  const git = readGitDates(root);
  if (!git) return async () => undefined;
  if (git.shallow) {
    diagnostics.warn('Shallow git clone: "added" dates may be wrong (use fetch-depth: 0)');
  }
  const gitRoot = await fs.realpath(git.root);
  return async (file) => git.dates.get(toPosix(path.relative(gitRoot, await fs.realpath(file))));
}

/**
 * Build the static site into `outDir`, or only validate the content when `check` is set.
 * The output directory is replaced only after generation succeeds.
 * @param {object} options
 * @param {string} options.root repository root (holds site.config.json)
 * @param {string} [options.contentDir]
 * @param {string} [options.siteDir]
 * @param {string} [options.outDir]
 * @param {string} [options.cacheDir] cache for generated thumbnails / display images
 * @param {boolean} [options.check] validate only, write nothing
 * @param {boolean} [options.strict] reject warnings before generating output
 */
export async function build({
  root,
  contentDir = path.join(root, 'content'),
  siteDir = path.join(root, 'site'),
  outDir = path.join(root, 'dist'),
  cacheDir = path.join(root, '.cache', 'media'),
  check = false,
  strict = false,
}) {
  const diagnostics = new Diagnostics();
  // Repository-relative paths (what GitHub annotations expect); absolute ones outside the repo.
  const displayPath = (p) => {
    const relative = path.relative(root, p);
    if (relative.startsWith('..') || path.isAbsolute(relative)) return toPosix(path.resolve(p));
    return toPosix(relative) || '.';
  };
  const config = await readConfig(root, diagnostics);
  const chinese = loadChineseMaps();
  const categories = await scanContent(contentDir, diagnostics, { displayPath });
  const addedDate = await makeDateLookup(root, diagnostics);

  const prompts = [];
  const sources = new Map();
  for (const category of categories) {
    for (const { slug, textPath, text, meta, images } of category.prompts) {
      const id = `${category.id}/${slug}`;
      const added =
        meta.date ?? (await addedDate(textPath)) ?? (await fs.stat(textPath)).mtime.toISOString();
      sources.set(id, images);
      prompts.push({
        id,
        category: category.id,
        slug,
        title: meta.title ?? defaultTitle(slug, category.title),
        text,
        tags: meta.tags ?? [],
        notes: meta.notes ?? null,
        model: meta.model ?? null,
        source: meta.source ?? null,
        language: meta.language ?? detectLanguage(text, chinese.t2s, chinese.simplifiedOnly),
        aspectRatio: extractAspectRatio(text),
        added: new Date(added).toISOString(),
        path: displayPath(textPath),
        images: [],
      });
    }
  }

  const jobs = prompts.flatMap((prompt) =>
    sources.get(prompt.id).map((image) => ({ prompt, image })),
  );
  const stats = { categories: categories.length, prompts: prompts.length, images: jobs.length };

  if (check) {
    await mapLimit(jobs, IMAGE_CONCURRENCY, async ({ image }) => {
      try {
        await readImageInfo(image.path);
      } catch (error) {
        diagnostics.error(`Unreadable image: ${error.message}`, displayPath(image.path));
      }
    });
    return { diagnostics, stats, index: null };
  }
  if (diagnostics.errors.length > 0 || (strict && diagnostics.warnings.length > 0)) {
    return { diagnostics, stats, index: null };
  }

  assertSafeOutDir(outDir, { root, sources: [contentDir, siteDir, path.join(root, 'docs')] });
  await fs.mkdir(path.dirname(outDir), { recursive: true });
  const temporary = await fs.mkdtemp(path.join(path.dirname(outDir), '.prompts-build-'));
  const stagingDir = path.join(temporary, 'next');
  const backupDir = path.join(temporary, 'previous');
  let retainBackup = false;
  try {
    await fs.mkdir(path.join(stagingDir, 'data'), { recursive: true });

    const processed = await mapLimit(jobs, IMAGE_CONCURRENCY, async ({ prompt, image }) => {
      try {
        return await publishImage(prompt, image, { outDir: stagingDir, cacheDir });
      } catch (error) {
        diagnostics.error(`Cannot process image: ${error.message}`, displayPath(image.path));
        return null;
      }
    });
    if (diagnostics.errors.length > 0) return { diagnostics, stats, index: null };
    jobs.forEach(({ prompt }, i) => prompt.images.push(processed[i]));

    const normalizeFull = createNormalizer([
      [...chinese.t2s.keys()].join(''),
      [...chinese.t2s.values()].join(''),
    ]);
    const corpus = prompts
      .flatMap((p) => [
        p.title,
        p.text,
        p.notes ?? '',
        p.model ?? '',
        p.id,
        ...p.tags,
        ...p.images.map((image) => image.label),
      ])
      .concat(categories.map((c) => c.title));
    const corpusChars = new Set(normalizeFull(corpus.join('\n')));

    const index = {
      version: INDEX_VERSION,
      generatedAt: new Date().toISOString(),
      // Shown in the footer as "Version: <date> (<commit>)".
      build: readGitVersion(root) ?? {
        version: new Date().toISOString().slice(0, 10),
        commit: null,
        sha: null,
      },
      site: config,
      categories: describeCategories(categories),
      tags: countValues(prompts.flatMap((p) => p.tags)),
      languages: countValues(prompts.map((p) => p.language)),
      search: { t2s: subsetForCorpus(chinese.t2s, corpusChars) },
      prompts,
    };

    const assets = await publishSite(siteDir, stagingDir);
    const { generatedAt, ...stable } = index;
    // Translations are loaded with ?v=<build id> too, so a changed translation changes the id.
    const translations = await hashFiles(path.join(siteDir, 'lang'));
    const buildId = sha256(JSON.stringify(stable), assets.hash, translations).slice(0, 12);
    await fs.writeFile(path.join(stagingDir, 'data', 'index.json'), JSON.stringify(index));
    const covers = new Map(prompts.map((p) => [p.id, sources.get(p.id)[0]?.path]));
    const docs = await publishDocs(index, { root, outDir: stagingDir, assetsDir: assets.dir });
    const { card: homeCard, ordered } = await publishPages(index, {
      outDir: stagingDir,
      cacheDir,
      siteDir,
      assetsDir: assets.dir,
      covers,
      docs,
    });
    await writeHtml(siteDir, stagingDir, {
      assetsDir: assets.dir,
      buildId,
      config,
      head: renderHomeHead({ site: config, card: homeCard, tags: index.tags }),
      prompts: renderPromptList({ prompts: ordered }),
    });

    let previous = false;
    try {
      await fs.rename(outDir, backupDir);
      previous = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await fs.rename(stagingDir, outDir);
    } catch (error) {
      if (previous) {
        try {
          await fs.rename(backupDir, outDir);
        } catch (restoreError) {
          retainBackup = true;
          throw new AggregateError(
            [error, restoreError],
            `Cannot publish or restore the site. The previous build is retained at ${backupDir}`,
            { cause: restoreError },
          );
        }
      }
      throw error;
    }
    return { diagnostics, stats, index };
  } finally {
    if (!retainBackup) await fs.rm(temporary, { recursive: true, force: true });
  }
}

async function publishImage(prompt, image, { outDir, cacheDir }) {
  const derived = await createDerivatives(image.path, { cacheDir });
  const originalUrl = `media/${encodePath(`${prompt.category}/${image.file}`)}`;
  const originalTarget = path.join(outDir, 'media', prompt.category, image.file);
  await fs.mkdir(path.dirname(originalTarget), { recursive: true });
  await fs.copyFile(image.path, originalTarget);

  const publish = async (variant, folder) => {
    const name = path.basename(variant.file);
    const target = path.join(outDir, 'media', folder, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(variant.file, target);
    return { src: `media/${folder}/${name}`, width: variant.width, height: variant.height };
  };

  return {
    file: image.file,
    label: image.label,
    width: derived.width,
    height: derived.height,
    bytes: derived.bytes,
    src: originalUrl,
    thumb: await publish(derived.thumb, 'thumbs'),
    display: derived.display
      ? await publish(derived.display, 'display')
      : { src: originalUrl, width: derived.width, height: derived.height },
  };
}

/**
 * Write a static page with a link preview image for every prompt, the web app manifest with its
 * icons, and (when the site address is known) sitemap.xml and the Atom feed.
 * @param {object} index the finished data/index.json
 * @param {object} options
 * @param {Map<string, string | undefined>} options.covers the first source image of each prompt
 * @param {{path: string}[]} options.docs the published documentation pages
 * @returns {Promise<{card: {src: string, width: number, height: number} | null, ordered: object[]}>}
 *   the gallery's link preview, and the prompts in the gallery's order
 */
async function publishPages(index, { outDir, cacheDir, siteDir, assetsDir, covers, docs }) {
  const catalog = createCatalog(index);
  // The gallery's default order (newest first), which "previous" and "next" follow too.
  const ordered = catalog.search(defaultState()).results.map((entry) => entry.prompt);
  const cardsDir = path.join(outDir, 'media', 'cards');
  await fs.mkdir(cardsDir, { recursive: true });
  const publishCard = async (variant) => {
    const name = path.basename(variant.file);
    await fs.copyFile(variant.file, path.join(cardsDir, name));
    return { src: `media/cards/${name}`, width: variant.width, height: variant.height };
  };

  await mapLimit(ordered, IMAGE_CONCURRENCY, async (prompt, i) => {
    const cover = covers.get(prompt.id);
    const card = cover ? await publishCard(await createSocialCard(cover, { cacheDir })) : null;
    const page = renderPromptPage({
      prompt,
      index,
      assetsDir,
      previous: ordered[i - 1],
      next: ordered[i + 1],
      related: catalog.related(prompt.id).map((entry) => entry.prompt),
      card,
    });
    const dir = path.join(outDir, 'p', prompt.category, prompt.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), page);
  });

  const newest = ordered
    .map((prompt) => covers.get(prompt.id))
    .filter(Boolean)
    .slice(0, COLLAGE_SIZE);
  const homeCard =
    newest.length > 0 ? await publishCard(await createCollage(newest, { cacheDir })) : null;

  const { site } = index;
  if (site.url) {
    await fs.writeFile(
      path.join(outDir, 'sitemap.xml'),
      renderSitemap({ site, prompts: ordered, docs }),
    );
    await fs.writeFile(path.join(outDir, 'feed.xml'), renderFeed({ site, prompts: ordered }));
  }
  await fs.writeFile(path.join(outDir, '404.html'), renderNotFoundPage({ site, assetsDir }));
  await fs.writeFile(path.join(outDir, 'manifest.webmanifest'), renderManifest({ site }));
  await fs.mkdir(path.join(outDir, 'icons'), { recursive: true });
  const icons = await createAppIcons(path.join(siteDir, 'favicon.svg'));
  for (const [name, data] of Object.entries(icons)) {
    await fs.writeFile(path.join(outDir, 'icons', name), data);
  }
  return { card: homeCard, ordered };
}

/**
 * Write the documentation pages with their images. Files the repository does not have are left out.
 * @returns {Promise<object[]>} the entries of DOCS that were published
 */
async function publishDocs(index, { root, outDir, assetsDir }) {
  const ifExists = (error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  };
  const texts = await Promise.all(
    DOCS.map((doc) => fs.readFile(path.join(root, doc.file), 'utf8').catch(ifExists)),
  );
  const docs = DOCS.filter((_, i) => texts[i] !== null);
  for (const [i, doc] of DOCS.entries()) {
    if (texts[i] === null) continue;
    const siteRoot = '../'.repeat(doc.path.split('/').length - 1);
    const html = renderMarkdown(texts[i], { file: doc.file, root: siteRoot, site: index.site });
    const page = renderDocPage({ doc, docs, html, root: siteRoot, index, assetsDir });
    await fs.mkdir(path.join(outDir, doc.path), { recursive: true });
    await fs.writeFile(path.join(outDir, doc.path, 'index.html'), page);
  }
  await fs
    .cp(path.join(root, DOC_IMAGES), path.join(outDir, DOC_IMAGES), { recursive: true })
    .catch(ifExists);
  return docs;
}

/** Hash the names and contents of the files directly in `dir` ('' when it does not exist). */
async function hashFiles(dir) {
  let names;
  try {
    names = (await fs.readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
  const contents = await Promise.all(names.map((name) => fs.readFile(path.join(dir, name))));
  return sha256(...names.flatMap((name, i) => [name, contents[i]]));
}

/** Copy site/src into a content-hashed assets folder (cache busting) plus other static files. */
async function publishSite(siteDir, outDir) {
  const srcDir = path.join(siteDir, 'src');
  const files = (await fs.readdir(srcDir)).filter((f) => /\.(js|css)$/.test(f)).sort();
  const contents = await Promise.all(files.map((f) => fs.readFile(path.join(srcDir, f))));
  const hash = sha256(...files.flatMap((f, i) => [f, contents[i]])).slice(0, 10);
  const dir = `assets/${hash}`;
  await fs.mkdir(path.join(outDir, dir), { recursive: true });
  await mapLimit(files, IMAGE_CONCURRENCY, (f, i) =>
    fs.writeFile(path.join(outDir, dir, f), contents[i]),
  );

  for (const entry of await fs.readdir(siteDir, { withFileTypes: true })) {
    if (['src', 'index.html'].includes(entry.name) || entry.name.startsWith('.')) continue;
    await fs.cp(path.join(siteDir, entry.name), path.join(outDir, entry.name), { recursive: true });
  }
  return { dir, hash };
}

async function writeHtml(siteDir, outDir, { assetsDir, buildId, config, head, prompts }) {
  const template = await fs.readFile(path.join(siteDir, 'index.html'), 'utf8');
  const values = {
    '%ASSETS%': assetsDir,
    '%BUILD%': buildId,
    '%TITLE%': escapeHtml(config.title),
    '%DESCRIPTION%': escapeHtml(config.description),
    '<!--%HEAD%-->': head,
    '<!--%PROMPTS%-->': prompts,
  };
  const html = template.replace(
    /%(?:ASSETS|BUILD|TITLE|DESCRIPTION)%|<!--%(?:HEAD|PROMPTS)%-->/g,
    (token) => values[token],
  );
  await fs.writeFile(path.join(outDir, 'index.html'), html);
}
