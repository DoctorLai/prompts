#!/usr/bin/env node
/**
 * Build the static site into dist/ (or only validate the content with --check).
 * Usage: node scripts/build.mjs [--check] [--strict] [--out <dir>] [--content <dir>]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from './lib/build.mjs';

export const USAGE = `Usage: node scripts/build.mjs [options]

  --check            Validate content only; write nothing
  --strict           Treat warnings as errors
  --out <dir>        Output directory (default: dist)
  --content <dir>    Content directory (default: content)
  -h, --help         Show this help`;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const plural = (count, noun, nouns = `${noun}s`) => `${count} ${count === 1 ? noun : nouns}`;

/**
 * Run the build command.
 * @param {string[]} argv arguments after the script name
 * @param {object} [io]
 * @param {string} [io.root] repository root
 * @param {string} [io.cwd] directory that relative --out / --content paths are resolved from
 * @param {(line: string) => void} [io.log]
 * @param {(line: string) => void} [io.error]
 * @param {boolean} [io.github] print diagnostics as GitHub Actions annotations
 * @returns {Promise<number>} exit code
 */
export async function main(
  argv,
  {
    root = ROOT,
    cwd = process.cwd(),
    log = console.log,
    error = console.error,
    github = Boolean(process.env.GITHUB_ACTIONS),
  } = {},
) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        check: { type: 'boolean', default: false },
        strict: { type: 'boolean', default: false },
        out: { type: 'string' },
        content: { type: 'string' },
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

  const started = performance.now();
  const outDir = values.out ? path.resolve(cwd, values.out) : path.join(root, 'dist');
  const contentDir = values.content ? path.resolve(cwd, values.content) : undefined;
  const { diagnostics, stats } = await build({
    root,
    contentDir,
    outDir,
    check: values.check,
    strict: values.strict,
  });
  diagnostics.report({ github, log: error });

  const { errors, warnings } = diagnostics;
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const summary = `${plural(stats.prompts, 'prompt')} and ${plural(stats.images, 'image')} in ${plural(stats.categories, 'category', 'categories')}`;
  const warningNote = warnings.length ? ` with ${plural(warnings.length, 'warning')}` : '';
  if (errors.length > 0) {
    error(
      `✗ ${plural(errors.length, 'error')}${warningNote}. The output directory was not changed.`,
    );
    return 1;
  }
  if (values.strict && warnings.length > 0) {
    error(`✗ ${plural(warnings.length, 'warning')}, failing because of --strict.`);
    return 1;
  }
  if (values.check) {
    log(`✓ Checked ${summary}${warningNote} in ${seconds}s.`);
  } else {
    const relative = path.relative(cwd, outDir);
    const target =
      relative.startsWith('..') || path.isAbsolute(relative) ? outDir : relative || '.';
    log(`✓ Built ${summary} into ${target}/${warningNote} in ${seconds}s.`);
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}
