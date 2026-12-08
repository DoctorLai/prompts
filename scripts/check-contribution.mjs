#!/usr/bin/env node
/**
 * Check the prompts and images changed on this branch (committed, uncommitted and untracked)
 * against the contribution rules in CONTRIBUTING.md. CI runs this on every pull request.
 * Usage: node scripts/check-contribution.mjs [--base <git ref>]
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { checkContribution, listChanges } from './lib/contribution.mjs';

export const USAGE = `Usage: node scripts/check-contribution.mjs [--base <ref>]

Checks the prompts and images you changed against the rules in CONTRIBUTING.md.

  --base <ref>   Branch or commit to compare with (default: origin/main, then main)
  -h, --help     Show this help`;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The first of origin/main and main that exists in the repository at `root`, or null. */
export function defaultBase(root) {
  for (const ref of ['origin/main', 'main']) {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
        cwd: root,
        stdio: 'ignore',
      });
      return ref;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

/**
 * Run the contribution check.
 * @param {string[]} argv arguments after the script name
 * @param {object} [io]
 * @param {string} [io.root] repository root
 * @param {(line: string) => void} [io.log]
 * @param {(line: string) => void} [io.error]
 * @param {boolean} [io.github] print problems as GitHub Actions annotations
 * @returns {Promise<number>} exit code: 0 passed, 1 problems found, 2 usage or git error
 */
export async function main(
  argv,
  {
    root = ROOT,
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
        base: { type: 'string' },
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

  const base = values.base ?? defaultBase(root);
  if (!base) {
    error('Cannot find origin/main or main to compare with. Pass --base <ref>.');
    return 2;
  }

  let changes;
  try {
    changes = listChanges(root, base);
  } catch (gitError) {
    error(`Cannot compare with "${base}": ${String(gitError.stderr || gitError.message).trim()}`);
    error('Pass an existing branch or commit with --base <ref> (fetch it first if needed).');
    return 2;
  }

  if (![...changes.keys()].some((file) => file.startsWith('content/'))) {
    log(`✓ No changes under content/ compared with ${base}.`);
    return 0;
  }

  const { diagnostics, prompts } = await checkContribution({ root, changes });
  log(`Content changed compared with ${base}:`);
  for (const { file, added } of prompts) log(`  ${added ? 'new    ' : 'changed'}  ${file}`);
  diagnostics.report({ github, log: error });

  const problems = diagnostics.errors.length;
  if (problems > 0) {
    error(`✗ ${problems} ${problems === 1 ? 'problem' : 'problems'} to fix (see CONTRIBUTING.md).`);
    return 1;
  }
  const count = prompts.length;
  log(
    `✓ ${count} changed ${count === 1 ? 'prompt follows' : 'prompts follow'} the contribution rules.`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}
