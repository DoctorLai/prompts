import fs from 'node:fs/promises';
import path from 'node:path';
import { humanize, validateCategoryMeta, validatePromptMeta } from './metadata.mjs';

export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];
export const PROMPT_EXTENSION = '.txt';
export const CATEGORY_META_FILE = '_category.json';
/** Larger images bloat the git history forever; JPEG or WebP versions are usually far smaller. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Natural ("human") order: 2 < 10, case-insensitive, with a stable tie-breaker. */
export function naturalCompare(a, b) {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** 1536 -> "1.5 KB", 10485760 -> "10 MB". */
export function formatBytes(bytes) {
  const [value, unit] = bytes >= 1024 * 1024 ? [bytes / 1024 / 1024, 'MB'] : [bytes / 1024, 'KB'];
  return `${Number(value.toFixed(1))} ${unit}`;
}

const extensionOf = (file) => path.extname(file).toLowerCase();
export const stemOf = (file) => file.slice(0, file.length - path.extname(file).length);
const isHidden = (name) => name.startsWith('.') || name.startsWith('_');

/**
 * Normalize prompt text for display and copying: strip a BOM, use \n line endings, trim
 * trailing spaces, collapse runs of blank lines and trim the whole text.
 */
export function cleanPromptText(raw) {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\u3000]+$/u, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Assign image files to prompts. An image belongs to the prompt whose slug equals the image's
 * file stem or prefixes it followed by "-": for prompt "12", both "12.png" and "12-3.jpg" match
 * (label "3"). The longest slug wins, so "night-kitchen-2.jpg" belongs to "night-kitchen" even
 * if a prompt called "night" exists.
 * @param {string[]} slugs prompt slugs in a category
 * @param {string[]} imageFiles image file names in the same category
 * @returns {{byPrompt: Map<string, {file: string, label: string}[]>, orphans: string[]}}
 */
export function pairImages(slugs, imageFiles) {
  const candidates = [...slugs].sort((a, b) => b.length - a.length);
  const byPrompt = new Map(slugs.map((slug) => [slug, []]));
  const orphans = [];
  for (const file of imageFiles) {
    const stem = stemOf(file);
    const owner = candidates.find((slug) => stem === slug || stem.startsWith(`${slug}-`));
    if (owner === undefined) orphans.push(file);
    else byPrompt.get(owner).push({ file, label: stem.slice(owner.length + 1) });
  }
  for (const images of byPrompt.values()) {
    images.sort((a, b) => naturalCompare(a.label, b.label) || naturalCompare(a.file, b.file));
  }
  return { byPrompt, orphans };
}

async function readJson(file, display, diagnostics) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    diagnostics.error(`Invalid JSON: ${error.message}`, display);
    return undefined;
  }
}

/**
 * @typedef {object} Category
 * @property {string} id the folder's path below the content folder, e.g. "girl/photo"
 * @property {string | null} parent the id of the enclosing category, null at the top level
 * @property {string} title
 * @property {string} description
 * @property {object[]} prompts the prompts directly in this folder (not in its sub-folders)
 */

/**
 * Scan `contentDir`. Every folder below it is a category, and folders can be nested to any
 * depth: `content/girl/photo/` is the category "girl/photo" inside "girl". In each folder,
 * every `<slug>.txt` is a prompt with optional `<slug>.json` metadata and images named
 * `<slug>.<ext>` / `<slug>-<label>.<ext>`, and `_category.json` describes the folder itself.
 * Other names starting with "." or "_" (such as `_drafts/`) are ignored.
 * @param {string} contentDir
 * @param {import('./diagnostics.mjs').Diagnostics} diagnostics
 * @param {{displayPath: (absolutePath: string) => string, maxImageBytes?: number}} options
 * @returns {Promise<Category[]>} every folder with prompts in it or in a sub-folder, each
 *   followed by its sub-folders, in natural order
 */
export async function scanContent(
  contentDir,
  diagnostics,
  { displayPath, maxImageBytes = MAX_IMAGE_BYTES },
) {
  let entries;
  try {
    entries = await fs.readdir(contentDir, { withFileTypes: true });
  } catch {
    diagnostics.error('Content directory not found', displayPath(contentDir));
    return [];
  }

  const context = { diagnostics, displayPath, maxImageBytes };
  const categories = [];
  for (const entry of entries.sort((a, b) => naturalCompare(a.name, b.name))) {
    if (isHidden(entry.name)) continue;
    const entryPath = path.join(contentDir, entry.name);
    if (!entry.isDirectory()) {
      if (extensionOf(entry.name) !== '.md') {
        diagnostics.warn('Ignoring file outside a category folder', displayPath(entryPath));
      }
      continue;
    }
    const tree = await scanTree(entry.name, null, entryPath, context);
    if (tree.length === 0) {
      diagnostics.warn('Category has no prompts (*.txt files)', displayPath(entryPath));
    }
    categories.push(...tree);
  }
  return categories;
}

/**
 * Scan a category folder and its sub-folders.
 * @returns {Promise<Category[]>} the category followed by its descendants, or nothing when
 *   neither the folder nor its sub-folders hold a prompt (the caller reports that once)
 */
async function scanTree(id, parent, dir, context) {
  const { category, folders } = await scanCategory(id, parent, dir, context);
  const descendants = [];
  const empty = [];
  for (const name of folders) {
    const tree = await scanTree(`${id}/${name}`, id, path.join(dir, name), context);
    if (tree.length === 0) empty.push(path.join(dir, name));
    descendants.push(...tree);
  }
  if (category.prompts.length === 0 && descendants.length === 0) return [];
  for (const folder of empty) {
    context.diagnostics.warn('Category has no prompts (*.txt files)', context.displayPath(folder));
  }
  return [category, ...descendants];
}

/**
 * Read the prompts of one folder.
 * @returns {Promise<{category: Category, folders: string[]}>} the folder's category and the
 *   names of its sub-folders, in natural order
 */
async function scanCategory(id, parent, dir, { diagnostics, displayPath, maxImageBytes }) {
  const texts = [];
  const sidecars = new Map();
  const images = [];
  const sizes = new Map();
  const folders = [];
  let meta = {};

  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const file = entry.name;
    const filePath = path.join(dir, file);
    if (file === CATEGORY_META_FILE) {
      const data = await readJson(filePath, displayPath(filePath), diagnostics);
      if (data !== undefined) meta = validateCategoryMeta(data, displayPath(filePath), diagnostics);
      continue;
    }
    if (isHidden(file)) continue;
    if (entry.isDirectory()) {
      folders.push(file);
      continue;
    }
    const extension = extensionOf(file);
    if (extension === PROMPT_EXTENSION) texts.push(file);
    else if (extension === '.json') sidecars.set(stemOf(file), file);
    else if (IMAGE_EXTENSIONS.includes(extension)) {
      images.push(file);
      const { size } = await fs.stat(filePath);
      sizes.set(file, size);
      if (size > maxImageBytes) {
        diagnostics.warn(
          `Image is ${formatBytes(size)}, over the ${formatBytes(maxImageBytes)} limit (save it as JPEG or WebP, or downscale it)`,
          displayPath(filePath),
        );
      }
    } else if (extension !== '.md') {
      diagnostics.warn(
        `Ignoring unsupported file type "${extension || file}"`,
        displayPath(filePath),
      );
    }
  }

  const slugs = texts.map(stemOf).sort(naturalCompare);
  const { byPrompt, orphans } = pairImages(slugs, images);
  for (const file of orphans) {
    diagnostics.warn(
      'Image does not match any prompt (name it <prompt>.<ext> or <prompt>-<n>.<ext>)',
      displayPath(path.join(dir, file)),
    );
  }
  for (const [stem, file] of sidecars) {
    if (!slugs.includes(stem)) {
      diagnostics.warn(
        `Metadata file has no matching ${stem}${PROMPT_EXTENSION}`,
        displayPath(path.join(dir, file)),
      );
    }
  }

  const prompts = [];
  for (const slug of slugs) {
    const textPath = path.join(dir, `${slug}${PROMPT_EXTENSION}`);
    const text = cleanPromptText(await fs.readFile(textPath, 'utf8'));
    if (!text) {
      diagnostics.error('Prompt text is empty', displayPath(textPath));
      continue;
    }
    let promptMeta = {};
    const sidecar = sidecars.get(slug);
    const metaPath = sidecar ? path.join(dir, sidecar) : null;
    if (metaPath) {
      const data = await readJson(metaPath, displayPath(metaPath), diagnostics);
      if (data !== undefined) {
        promptMeta = validatePromptMeta(data, displayPath(metaPath), diagnostics);
      }
    }

    const promptImages = byPrompt.get(slug).map((image) => ({
      ...image,
      path: path.join(dir, image.file),
      bytes: sizes.get(image.file),
    }));
    if (promptImages.length === 0) {
      diagnostics.warn('Prompt has no images', displayPath(textPath));
    }
    if (promptMeta.cover) {
      const index = promptImages.findIndex((image) => image.file === promptMeta.cover);
      if (index === -1) {
        diagnostics.warn(`Cover image "${promptMeta.cover}" not found`, displayPath(textPath));
      } else {
        promptImages.unshift(...promptImages.splice(index, 1));
      }
    }
    prompts.push({ slug, textPath, metaPath, text, meta: promptMeta, images: promptImages });
  }

  const category = {
    id,
    parent,
    title: meta.title ?? humanize(id.slice(id.lastIndexOf('/') + 1)),
    description: meta.description ?? '',
    prompts,
  };
  return { category, folders: folders.sort(naturalCompare) };
}
