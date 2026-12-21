import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MAX_IMAGE_BYTES, scanContent, stemOf } from './content.mjs';
import { Diagnostics } from './diagnostics.mjs';
import { readImageInfo } from './images.mjs';

/** Lowercase words in any script, joined by single hyphens: "rainy-cafe", "08", "深夜-厨房". */
export const NAME_PATTERN = /^[\p{Ll}\p{Lo}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{N}]+)*$/u;

const toPosix = (p) => p.split(path.sep).join('/');

/** "Rainy Cafe_v2" -> "rainy-cafe-v2". */
export function suggestName(name) {
  const suggestion = name
    .toLowerCase()
    .replace(/[\s_.]+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
  return suggestion || 'my-prompt';
}

/**
 * Parse `git diff --name-status -z` output.
 * @param {string} output
 * @returns {{status: string, file: string, from?: string}[]}
 */
export function parseNameStatus(output) {
  const changes = [];
  const tokens = output.split('\0');
  for (let i = 0; i < tokens.length;) {
    const status = tokens[i].trim();
    if (!status) {
      i += 1;
    } else if (status[0] === 'R' || status[0] === 'C') {
      changes.push({ status: status[0], from: tokens[i + 1], file: tokens[i + 2] });
      i += 3;
    } else {
      changes.push({ status: status[0], file: tokens[i + 1] });
      i += 2;
    }
  }
  return changes;
}

/**
 * Files changed compared with `base`: commits on this branch (`base...HEAD`) plus uncommitted
 * and untracked files, so contributors can check their work before committing.
 * @param {string} root project root
 * @param {string} base git ref or commit, e.g. "origin/main"
 * @returns {Map<string, 'added' | 'modified' | 'deleted'>} paths relative to `root`
 */
export function listChanges(root, base) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const top = git('rev-parse', '--show-toplevel').trim();
  const realRoot = realpathSync(root);
  const changes = new Map();
  const record = (file, kind) => {
    const key = toPosix(path.relative(realRoot, path.join(top, file)));
    if (changes.get(key) !== 'added') changes.set(key, kind);
  };

  for (const range of [`${base}...HEAD`, 'HEAD']) {
    const diff = git('diff', '--name-status', '-z', '--find-renames', range);
    for (const { status, file, from } of parseNameStatus(diff)) {
      if (status === 'R') record(from, 'deleted');
      if (status === 'D') record(file, 'deleted');
      else record(file, status === 'A' || status === 'C' ? 'added' : 'modified');
    }
  }
  const untracked = git('ls-files', '--others', '--exclude-standard', '--full-name', '-z');
  for (const file of untracked.split('\0')) {
    if (file) record(file, 'added');
  }
  return changes;
}

const splitPath = (file) => ({
  dir: path.posix.dirname(file),
  stem: stemOf(path.posix.basename(file)),
});
const relatedStems = (a, b) => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`);

/**
 * Check the prompts touched by `changes` against the contribution rules in CONTRIBUTING.md:
 * - everything the build reports about a touched file (even warnings) must be fixed;
 * - new prompts need a clean file name, a title and at least one tag;
 * - new or changed images need a clean name and must be readable and not duplicates.
 * Only touched files can fail, so problems that already exist elsewhere never block a PR.
 * @param {object} options
 * @param {string} options.root project root; `changes` paths are relative to it
 * @param {Map<string, string>} options.changes from listChanges()
 * @param {string} [options.contentDir]
 * @param {number} [options.maxImageBytes]
 * @returns {Promise<{diagnostics: Diagnostics, prompts: {file: string, added: boolean}[]}>}
 */
export async function checkContribution({
  root,
  changes,
  contentDir = path.join(root, 'content'),
  maxImageBytes = MAX_IMAGE_BYTES,
}) {
  // Compare real paths: git reports them with symlinks resolved (e.g. macOS /var -> /private/var).
  const realRoot = realpathSync(root);
  let realContent = contentDir;
  try {
    realContent = realpathSync(contentDir);
  } catch {
    // A missing folder is reported by scanContent.
  }
  const display = (p) => toPosix(path.relative(realRoot, p));
  const scan = new Diagnostics();
  const categories = await scanContent(realContent, scan, { displayPath: display, maxImageBytes });
  const result = new Diagnostics();

  const isChanged = (file) => ['added', 'modified'].includes(changes.get(file));
  const changedFiles = [...changes.keys()].filter(isChanged);
  const deleted = [...changes.keys()].filter((f) => changes.get(f) === 'deleted').map(splitPath);
  // Deleting an image (or a prompt) affects files paired with it by name.
  const relatesToDeletion = (file) => {
    const { dir, stem } = splitPath(file);
    return deleted.some((d) => d.dir === dir && relatedStems(d.stem, stem));
  };

  const touched = new Set(changedFiles);
  const prompts = [];
  const allImages = [];
  for (const category of categories) {
    for (const prompt of category.prompts) {
      const textFile = display(prompt.textPath);
      const metaFile = prompt.metaPath ? display(prompt.metaPath) : null;
      const images = prompt.images.map((image) => ({ ...image, file: display(image.path) }));
      allImages.push(...images);
      const files = [textFile, metaFile, ...images.map((image) => image.file)].filter(Boolean);
      if (!files.some((file) => isChanged(file) || relatesToDeletion(file))) continue;
      for (const file of files) touched.add(file);
      prompts.push({
        category,
        prompt,
        textFile,
        metaFile,
        images,
        added: changes.get(textFile) === 'added',
      });
    }
  }
  const isTouched = (file) =>
    touched.has(file) ||
    relatesToDeletion(file) ||
    changedFiles.some((changed) => changed.startsWith(`${file}/`));

  for (const { message, file } of scan.items) {
    if (file && isTouched(file)) result.error(message, file);
  }

  for (const { category, prompt, textFile, metaFile, added } of prompts) {
    if (!added) continue;
    if (!NAME_PATTERN.test(prompt.slug)) {
      result.error(
        `Name "${prompt.slug}" should use lowercase letters, digits and hyphens, e.g. "${suggestName(prompt.slug)}"`,
        textFile,
      );
    }
    const folders = category.id.split('/');
    if (!folders.every((folder) => NAME_PATTERN.test(folder))) {
      result.error(
        `Category folder "${category.id}" should use lowercase letters, digits and hyphens, e.g. "${folders.map(suggestName).join('/')}"`,
        textFile,
      );
    }
    const metaTarget = metaFile ?? textFile;
    if (!prompt.meta.title) {
      result.error(`New prompts need a "title" in ${prompt.slug}.json`, metaTarget);
    }
    if (!prompt.meta.tags?.length) {
      result.error(`New prompts need at least one tag in ${prompt.slug}.json`, metaTarget);
    }
  }

  const sameBytes = new Map();
  const digestOf = new Map();
  for (const image of allImages) {
    const digest = createHash('sha256')
      .update(await fs.readFile(image.path))
      .digest('hex');
    digestOf.set(image.file, digest);
    sameBytes.set(digest, [...(sameBytes.get(digest) ?? []), image.file]);
  }
  for (const { prompt, images } of prompts) {
    for (const image of images) {
      if (!isChanged(image.file)) continue;
      const stem = stemOf(path.posix.basename(image.file));
      const { label } = image;
      if (changes.get(image.file) === 'added' && label && !NAME_PATTERN.test(label)) {
        const slug = NAME_PATTERN.test(prompt.slug) ? prompt.slug : suggestName(prompt.slug);
        result.error(
          `Name "${stem}" should use lowercase letters, digits and hyphens, e.g. "${slug}-${suggestName(label)}"`,
          image.file,
        );
      }
      const extension = path.posix.extname(image.file);
      if (extension !== extension.toLowerCase()) {
        result.error(`Use a lowercase file extension ("${extension.toLowerCase()}")`, image.file);
      }
      try {
        await readImageInfo(image.path);
      } catch (error) {
        result.error(`Unreadable image: ${error.message}`, image.file);
      }
      const twin = sameBytes.get(digestOf.get(image.file)).find((file) => file !== image.file);
      if (twin) result.error(`Same image as ${twin}`, image.file);
    }
  }

  return {
    diagnostics: result,
    prompts: prompts.map(({ textFile, added }) => ({ file: textFile, added })),
  };
}
