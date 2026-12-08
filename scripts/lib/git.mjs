import { execFileSync } from 'node:child_process';

/**
 * Parse `git log --reverse -M --name-status -z --format=%x1e%aI` output into a map of
 * repository-relative path -> ISO date when the file was first added. Renames carry the
 * original date over to the new path, so moving files does not reset their "added" date.
 * @param {string} output
 * @returns {Map<string, string>}
 */
export function parseGitLog(output) {
  const added = new Map();
  for (const chunk of output.split('\x1e')) {
    if (!chunk.trim()) continue;
    const tokens = chunk.split('\0');
    const date = tokens[0].trim();
    for (let i = 1; i < tokens.length;) {
      const status = tokens[i].trim();
      if (!status) {
        i += 1;
        continue;
      }
      const kind = status[0];
      if (kind === 'R' || kind === 'C') {
        const [from, to] = [tokens[i + 1], tokens[i + 2]];
        if (kind === 'R') {
          added.set(to, added.get(from) ?? date);
          added.delete(from);
        } else if (!added.has(to)) {
          added.set(to, date);
        }
        i += 3;
        continue;
      }
      const file = tokens[i + 1];
      if (kind === 'A') {
        const previous = added.get(file);
        if (!previous || Date.parse(date) < Date.parse(previous)) added.set(file, date);
      } else if (kind === 'D') {
        added.delete(file);
      }
      i += 2;
    }
  }
  return added;
}

/**
 * Describe the checked-out commit, for the "Version: <date> (<commit>)" footer.
 * @param {string} cwd
 * @returns {{version: string, commit: string, sha: string} | null} the commit date (UTC,
 *   YYYY-MM-DD), short and full hash; null when git or a commit is unavailable
 */
export function readGitVersion(cwd) {
  try {
    const output = execFileSync('git', ['log', '-1', '--no-show-signature', '--format=%H%n%cI'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const [sha, date] = output.trim().split('\n');
    const time = Date.parse(date);
    if (!/^[0-9a-f]{40,64}$/.test(sha) || Number.isNaN(time)) return null;
    return { version: new Date(time).toISOString().slice(0, 10), commit: sha.slice(0, 7), sha };
  } catch {
    return null;
  }
}

/**
 * Read first-added dates for every file in the repository containing `cwd`.
 * @param {string} cwd
 * @returns {{root: string, dates: Map<string, string>, shallow: boolean} | null}
 *   null when git (or the repository) is unavailable.
 */
export function readGitDates(cwd) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  try {
    const root = git('rev-parse', '--show-toplevel').trim();
    const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
    const output = git('log', '--reverse', '-M', '--name-status', '-z', '--format=%x1e%aI');
    return { root, dates: parseGitLog(output), shallow };
  } catch {
    return null;
  }
}
