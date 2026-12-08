import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createNormalizer } from '../../site/src/search.js';
import { loadChineseMaps, subsetForCorpus } from './chinese.mjs';
import { naturalCompare, scanContent } from './content.mjs';
import { Diagnostics } from './diagnostics.mjs';
import { readGitDates, readGitVersion } from './git.mjs';
import { createDerivatives, mapLimit, readImageInfo } from './images.mjs';
import { defaultTitle, detectLanguage, extractAspectRatio } from './metadata.mjs';

/** Bump when the shape of data/index.json changes incompatibly. */
export const INDEX_VERSION = 1;
const IMAGE_CONCURRENCY = 4;
const DEFAULT_CONFIG = {
  title: 'Prompts',
  description: '',
  repository: '',
  branch: 'main',
  url: '',
  buyMeACoffee: '',
  disqus: '',
};

/** Disqus shortnames are letters, digits, "-" and "_"; they become part of a script address. */
const DISQUS_SHORTNAME = /^[a-z0-9_-]{1,64}$/i;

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

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );

async function readConfig(root, diagnostics) {
  const file = path.join(root, 'site.config.json');
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'));
    const config = { ...DEFAULT_CONFIG };
    for (const key of Object.keys(DEFAULT_CONFIG)) {
      if (data[key] === undefined) continue;
      if (typeof data[key] === 'string') config[key] = data[key].trim();
      else diagnostics.error(`"${key}" must be a string`, 'site.config.json');
    }
    config.repository = config.repository.replace(/\/+$/, '');
    // Used as a link on every page, so only allow web addresses (no javascript: URLs).
    if (config.buyMeACoffee && !isHttpsUrl(config.buyMeACoffee)) {
      diagnostics.error('"buyMeACoffee" must be an https:// address', 'site.config.json');
      config.buyMeACoffee = '';
    }
    // The public address of the site: comment threads link to "<url>#!/prompt/<id>".
    if (config.url && (!isHttpsUrl(config.url) || /[?#]/.test(config.url))) {
      diagnostics.error('"url" must be an https:// address without "?" or "#"', 'site.config.json');
      config.url = '';
    }
    if (config.disqus && !DISQUS_SHORTNAME.test(config.disqus)) {
      diagnostics.error(
        '"disqus" must be a Disqus shortname: letters, digits, "-" and "_"',
        'site.config.json',
      );
      config.disqus = '';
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

const isWithin = (child, parent) => {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/** The output folder is wiped on every build: refuse anything overlapping the sources. */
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
 * Nothing is written when validation reports errors.
 * @param {object} options
 * @param {string} options.root repository root (holds site.config.json)
 * @param {string} [options.contentDir]
 * @param {string} [options.siteDir]
 * @param {string} [options.outDir]
 * @param {string} [options.cacheDir] cache for generated thumbnails / display images
 * @param {boolean} [options.check] validate only, write nothing
 */
export async function build({
  root,
  contentDir = path.join(root, 'content'),
  siteDir = path.join(root, 'site'),
  outDir = path.join(root, 'dist'),
  cacheDir = path.join(root, '.cache', 'media'),
  check = false,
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
  if (diagnostics.errors.length > 0) return { diagnostics, stats, index: null };

  assertSafeOutDir(outDir, { root, sources: [contentDir, siteDir] });
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outDir, 'data'), { recursive: true });

  const processed = await mapLimit(jobs, IMAGE_CONCURRENCY, async ({ prompt, image }) => {
    try {
      return await publishImage(prompt, image, { outDir, cacheDir });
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
    categories: categories.map(({ id, title, description, prompts: list }) => ({
      id,
      title,
      description,
      count: list.length,
    })),
    tags: countValues(prompts.flatMap((p) => p.tags)),
    languages: countValues(prompts.map((p) => p.language)),
    search: { t2s: subsetForCorpus(chinese.t2s, corpusChars) },
    prompts,
  };

  const assets = await publishSite(siteDir, outDir);
  const { generatedAt, ...stable } = index;
  // Translations are loaded with ?v=<build id> too, so a changed translation changes the id.
  const translations = await hashFiles(path.join(siteDir, 'lang'));
  const buildId = sha256(JSON.stringify(stable), assets.hash, translations).slice(0, 12);
  await fs.writeFile(path.join(outDir, 'data', 'index.json'), JSON.stringify(index));
  await writeHtml(siteDir, outDir, { assetsDir: assets.dir, buildId, config });
  return { diagnostics, stats, index };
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
  await Promise.all(files.map((f, i) => fs.writeFile(path.join(outDir, dir, f), contents[i])));

  for (const entry of await fs.readdir(siteDir, { withFileTypes: true })) {
    if (['src', 'index.html'].includes(entry.name) || entry.name.startsWith('.')) continue;
    await fs.cp(path.join(siteDir, entry.name), path.join(outDir, entry.name), { recursive: true });
  }
  return { dir, hash };
}

async function writeHtml(siteDir, outDir, { assetsDir, buildId, config }) {
  const template = await fs.readFile(path.join(siteDir, 'index.html'), 'utf8');
  const html = template
    .replaceAll('%ASSETS%', assetsDir)
    .replaceAll('%BUILD%', buildId)
    .replaceAll('%TITLE%', escapeHtml(config.title))
    .replaceAll('%DESCRIPTION%', escapeHtml(config.description));
  await fs.writeFile(path.join(outDir, 'index.html'), html);
}
