import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'vitest';
import { parseGitLog, readGitVersion } from '../../scripts/lib/git.mjs';

/** Build `git log --reverse -M --name-status -z --format=%x1e%aI` style output. */
const log = (...commits) =>
  commits.map(([date, ...entries]) => `\x1e${date}\0\n${entries.flat().join('\0')}\0`).join('');

describe('parseGitLog', () => {
  it('tracks first-added dates across renames, deletions and copies', () => {
    const dates = parseGitLog(
      log(
        ['2026-01-01T10:00:00+01:00', ['A', 'girl/01.txt'], ['A', 'girl/02.txt'], ['A', 'old.txt']],
        ['2026-02-01T10:00:00+01:00', ['M', 'girl/01.txt'], ['D', 'old.txt']],
        [
          '2026-03-01T10:00:00+01:00',
          ['R100', 'girl/01.txt', 'content/girl/01.txt'],
          ['C075', 'girl/02.txt', 'content/girl/02-copy.txt'],
          ['A', 'old.txt'],
        ],
      ),
    );
    assert.deepEqual(Object.fromEntries(dates), {
      'content/girl/01.txt': '2026-01-01T10:00:00+01:00',
      'girl/02.txt': '2026-01-01T10:00:00+01:00',
      'content/girl/02-copy.txt': '2026-03-01T10:00:00+01:00',
      'old.txt': '2026-03-01T10:00:00+01:00',
    });
  });

  it('keeps the earliest date when a path is added on two branches', () => {
    const dates = parseGitLog(
      log(['2026-05-01T00:00:00Z', ['A', 'a.txt']], ['2026-04-30T23:00:00-05:00', ['A', 'a.txt']]),
    );
    assert.equal(dates.get('a.txt'), '2026-05-01T00:00:00Z');
  });

  it('handles paths with spaces and non-ASCII characters', () => {
    const dates = parseGitLog(log(['2026-01-01T00:00:00Z', ['A', 'girl/深夜 厨房.txt']]));
    assert.deepEqual([...dates.keys()], ['girl/深夜 厨房.txt']);
  });
});

describe('readGitVersion', () => {
  it('describes HEAD by its commit date in UTC and its short hash', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'prompts-git-'));
    const env = {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
      GIT_COMMITTER_DATE: '2026-07-13T23:30:00-05:00',
    };
    const git = (...args) =>
      execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
        cwd: dir,
        env,
        encoding: 'utf8',
      });
    try {
      git('init', '-q');
      assert.equal(readGitVersion(dir), null, 'no commit yet');
      git('commit', '-q', '--allow-empty', '-m', 'First');
      const sha = git('rev-parse', 'HEAD').trim();
      assert.deepEqual(readGitVersion(dir), {
        version: '2026-07-14',
        commit: sha.slice(0, 7),
        sha,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
