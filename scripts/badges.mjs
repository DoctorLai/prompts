#!/usr/bin/env node
/**
 * Write shields.io endpoint badges (https://shields.io/badges/endpoint-badge) for the README.
 * The Badges workflow publishes them on the "badges" branch, because main is protected.
 * Usage: node scripts/badges.mjs --languages <file> [--out <dir>]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LOCALES } from '../site/src/i18n.js';
import { scanContent } from './lib/content.mjs';
import { Diagnostics } from './lib/diagnostics.mjs';

export const USAGE = `Usage: node scripts/badges.mjs --languages <file> [options]

Writes javascript.json, prompts.json, images.json and ui-languages.json.

  --languages <file>  Bytes of code per language, as returned by
                      gh api repos/OWNER/REPO/languages
  --out <dir>         Output directory (default: badges)
  -h, --help          Show this help`;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JAVASCRIPT_COLOR = 'f1e05a';
const COUNT_COLOR = '2f5fd0';

/**
 * The share of `language` in the repository, in percent.
 * @param {Record<string, number>} languages bytes of code per language
 * @param {string} language
 * @returns {number | null} null when the repository has no code
 */
export function languageShare(languages, language) {
  const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  return total > 0 ? ((languages[language] ?? 0) / total) * 100 : null;
}

const badge = (label, message, color, extra = {}) => ({
  schemaVersion: 1,
  label,
  message,
  color,
  ...extra,
});

/**
 * The badges to write, by file name.
 * @param {{languages: Record<string, number>, prompts: number, images: number, locales: number}} stats
 */
export function createBadges({ languages, prompts, images, locales }) {
  const share = languageShare(languages, 'JavaScript');
  return {
    'javascript.json': badge(
      'JavaScript',
      share === null ? 'n/a' : `${share.toFixed(1)}%`,
      JAVASCRIPT_COLOR,
      { namedLogo: 'javascript' },
    ),
    'prompts.json': badge('prompts', String(prompts), COUNT_COLOR),
    'images.json': badge('images', String(images), COUNT_COLOR),
    'ui-languages.json': badge('UI languages', String(locales), COUNT_COLOR),
  };
}

const isLanguageStats = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.values(value).every((bytes) => Number.isFinite(bytes) && bytes >= 0);

/**
 * Run the badges command.
 * @param {string[]} argv arguments after the script name
 * @param {object} [io]
 * @param {string} [io.root] repository root
 * @param {string} [io.cwd] directory that relative paths are resolved from
 * @param {(line: string) => void} [io.log]
 * @param {(line: string) => void} [io.error]
 * @returns {Promise<number>} exit code
 */
export async function main(
  argv,
  { root = ROOT, cwd = process.cwd(), log = console.log, error = console.error } = {},
) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        languages: { type: 'string' },
        out: { type: 'string', default: 'badges' },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }));
  } catch (parseError) {
    error(`${parseError.message}\n\n${USAGE}`);
    return 2;
  }
  if (values.help) {
    log(USAGE);
    return 0;
  }
  if (!values.languages) {
    error(`--languages is required.\n\n${USAGE}`);
    return 2;
  }

  let languages;
  try {
    languages = JSON.parse(await fs.readFile(path.resolve(cwd, values.languages), 'utf8'));
  } catch (readError) {
    error(`✗ Cannot read ${values.languages}: ${readError.message}`);
    return 1;
  }
  if (!isLanguageStats(languages)) {
    error(`✗ ${values.languages} must map language names to byte counts.`);
    return 1;
  }

  const categories = await scanContent(path.join(root, 'content'), new Diagnostics(), {
    displayPath: (file) => path.relative(root, file),
  });
  const prompts = categories.flatMap((category) => category.prompts);
  const badges = createBadges({
    languages,
    prompts: prompts.length,
    images: prompts.reduce((sum, prompt) => sum + prompt.images.length, 0),
    locales: LOCALES.length,
  });
  const outDir = path.resolve(cwd, values.out);
  await fs.mkdir(outDir, { recursive: true });
  for (const [file, data] of Object.entries(badges)) {
    await fs.writeFile(path.join(outDir, file), `${JSON.stringify(data, null, 2)}\n`);
  }
  const relative = path.relative(cwd, outDir);
  const target = relative.startsWith('..') || path.isAbsolute(relative) ? outDir : relative || '.';
  log(`✓ Wrote ${Object.keys(badges).length} badges to ${target}/`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}
