import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import sharp from 'sharp';
import { USAGE, main } from '../../scripts/check-contribution.mjs';
import {
  checkContribution,
  listChanges,
  parseNameStatus,
  suggestName,
} from '../../scripts/lib/contribution.mjs';

async function runCli(argv, root) {
  const out = [];
  const err = [];
  const code = await main(argv, {
    root,
    log: (line) => out.push(line),
    error: (line) => err.push(line),
    github: false,
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

/** A scratch git repository with helpers to write files under content/. */
function fixtureRepo(root, branch) {
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: root,
      stdio: 'pipe',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    });
  const file = (name) => path.join(root, 'content', name);
  const write = async (name, data) => {
    await fs.mkdir(path.dirname(file(name)), { recursive: true });
    await fs.writeFile(file(name), data);
  };
  git('init', '--quiet', `--initial-branch=${branch}`);
  return { git, file, write };
}

const png = (r, g, b, size = 16) =>
  sharp({ create: { width: size, height: size, channels: 3, background: { r, g, b } } })
    .png()
    .toBuffer();
const meta = (title) => JSON.stringify({ title, tags: ['test'] });

describe('parseNameStatus', () => {
  it('reads modifications, renames, deletions and additions', () => {
    const output = 'M\0a.txt\0R087\0old.png\0new.png\0D\0gone.txt\0A\0深夜 1.txt\0';
    assert.deepEqual(parseNameStatus(output), [
      { status: 'M', file: 'a.txt' },
      { status: 'R', from: 'old.png', file: 'new.png' },
      { status: 'D', file: 'gone.txt' },
      { status: 'A', file: '深夜 1.txt' },
    ]);
  });
});

describe('suggestName', () => {
  it('turns arbitrary names into lowercase hyphenated ones', () => {
    assert.equal(suggestName('Rainy Cafe_v2'), 'rainy-cafe-v2');
    assert.equal(suggestName('深夜 厨房!'), '深夜-厨房');
    assert.equal(suggestName('!!!'), 'my-prompt');
  });
});

describe('checkContribution', () => {
  let root;
  let changes;
  let result;

  let git;
  let file;
  let write;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-contrib-'));
    ({ git, file, write } = fixtureRepo(root, 'main'));

    // Already on main: two existing problems (an orphan image, a prompt without images).
    await write('cats/tabby.txt', 'Tabby');
    await write('cats/tabby.json', meta('Tabby'));
    await write('cats/tabby.png', await png(200, 0, 0));
    await write('cats/plain.txt', 'Plain, without metadata');
    await write('cats/plain.png', await png(0, 200, 0));
    await write('cats/pair.txt', 'Pair');
    await write('cats/pair.json', meta('Pair'));
    await write('cats/pair-1.png', await png(0, 0, 200));
    await write('cats/pair-2.png', await png(200, 200, 0));
    await write('cats/move-me.txt', 'A prompt that moves to another category');
    await write('cats/move-me.png', await png(50, 50, 50));
    await write('cats/gone.txt', 'A prompt whose text gets deleted');
    await write('cats/gone.json', meta('Gone'));
    await write('cats/gone-1.png', await png(70, 30, 10));
    await write('cats/old-orphan.png', await png(90, 90, 90));
    await write('cats/lonely.txt', 'No image yet');
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    git('switch', '--quiet', '-c', 'feature');

    // The contribution.
    await write('cats/rainy-cafe.txt', 'Rainy cafe');
    await write('cats/rainy-cafe.json', meta('Rainy cafe'));
    await write('cats/rainy-cafe-1.png', await png(120, 0, 120));
    await write('cats/no-meta.txt', 'No metadata');
    await write('cats/no-meta.png', await png(0, 120, 120));
    await write('cats/Bad Name.txt', 'Bad name');
    await write('cats/Bad Name.json', meta('Bad name'));
    await write('cats/Bad Name-Two.PNG', await png(10, 20, 30));
    await write('cats/copycat.txt', 'Copycat');
    await write('cats/copycat.json', meta('Copycat'));
    await write('cats/copycat.png', await png(200, 0, 0));
    await write('cats/huge.txt', 'Huge');
    await write('cats/huge.json', meta('Huge'));
    await write(
      'cats/huge.png',
      await sharp({
        create: {
          width: 64,
          height: 64,
          channels: 3,
          noise: { type: 'gaussian', mean: 128, sigma: 60 },
        },
      })
        .png()
        .toBuffer(),
    );
    await write('cats/broken.txt', 'Broken');
    await write('cats/broken.json', meta('Broken'));
    await write('cats/broken.png', 'not really a png');
    await write('cats/indoor/sleepy.txt', 'A new prompt in a nested category');
    await write('cats/indoor/sleepy.json', meta('Sleepy'));
    await write('cats/indoor/sleepy.png', await png(30, 60, 90));
    await write('cats/Big Cats/lion.txt', 'A nested category with a bad folder name');
    await write('cats/Big Cats/lion.json', meta('Lion'));
    await write('cats/Big Cats/lion.png', await png(160, 110, 40));
    await write('cats/photo.heic', 'heic');
    await write('cats/plain.txt', 'Plain, edited');
    await fs.rm(file('cats/pair-1.png'));
    await fs.rm(file('cats/pair-2.png'));
    await fs.rm(file('cats/gone.txt'));
    await fs.rm(file('cats/gone.json'));
    git('add', '-A');
    git('commit', '--quiet', '-m', 'contribution');
    await fs.mkdir(file('dogs/puppies'), { recursive: true });
    git('mv', 'content/cats/move-me.txt', 'content/cats/move-me.png', 'content/dogs/puppies/');
    await write('cats/draft.txt', 'Untracked draft');

    changes = listChanges(root, 'main');
    result = await checkContribution({ root, changes, maxImageBytes: 2000 });
  });

  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it('lists committed, uncommitted and untracked changes', () => {
    const kinds = Object.fromEntries(
      ['rainy-cafe.txt', 'plain.txt', 'pair-1.png', 'draft.txt', 'move-me.txt'].map((name) => [
        name,
        changes.get(`content/cats/${name}`),
      ]),
    );
    assert.deepEqual(kinds, {
      'rainy-cafe.txt': 'added',
      'plain.txt': 'modified',
      'pair-1.png': 'deleted',
      'draft.txt': 'added',
      'move-me.txt': 'deleted',
    });
    assert.equal(
      changes.get('content/dogs/puppies/move-me.txt'),
      'modified',
      'moving into a nested folder is not a new prompt',
    );
  });

  it('summarizes the new and changed prompts', () => {
    const summary = result.prompts.map(({ file, added }) => `${added ? 'new' : 'changed'} ${file}`);
    assert.deepEqual(summary.sort(), [
      'changed content/cats/pair.txt',
      'changed content/cats/plain.txt',
      'changed content/dogs/puppies/move-me.txt',
      'new content/cats/Bad Name.txt',
      'new content/cats/Big Cats/lion.txt',
      'new content/cats/broken.txt',
      'new content/cats/copycat.txt',
      'new content/cats/draft.txt',
      'new content/cats/huge.txt',
      'new content/cats/indoor/sleepy.txt',
      'new content/cats/no-meta.txt',
      'new content/cats/rainy-cafe.txt',
    ]);
  });

  it('reports every rule a touched file breaks, and nothing else', () => {
    // Noise images vary in size and sharp's wording varies by version: compare the gist.
    const found = result.diagnostics.items
      .map(({ level, file: name, message }) =>
        `${level} ${name}: ${message}`
          .replace(/Image is [\d.]+ KB/, 'Image is N KB')
          .replace(/(Unreadable image):.*/, '$1'),
      )
      .sort();
    assert.deepEqual(found, [
      'error content/cats/Bad Name-Two.PNG: Name "Bad Name-Two" should use lowercase letters, digits and hyphens, e.g. "bad-name-two"',
      'error content/cats/Bad Name-Two.PNG: Use a lowercase file extension (".png")',
      'error content/cats/Bad Name.txt: Name "Bad Name" should use lowercase letters, digits and hyphens, e.g. "bad-name"',
      'error content/cats/Big Cats/lion.txt: Category folder "cats/Big Cats" should use lowercase letters, digits and hyphens, e.g. "cats/big-cats"',
      'error content/cats/broken.png: Unreadable image',
      'error content/cats/copycat.png: Same image as content/cats/tabby.png',
      'error content/cats/draft.txt: New prompts need a "title" in draft.json',
      'error content/cats/draft.txt: New prompts need at least one tag in draft.json',
      'error content/cats/draft.txt: Prompt has no images',
      'error content/cats/gone-1.png: Image does not match any prompt (name it <prompt>.<ext> or <prompt>-<n>.<ext>)',
      'error content/cats/huge.png: Image is N KB, over the 2 KB limit (save it as JPEG or WebP, or downscale it)',
      'error content/cats/no-meta.txt: New prompts need a "title" in no-meta.json',
      'error content/cats/no-meta.txt: New prompts need at least one tag in no-meta.json',
      'error content/cats/pair.txt: Prompt has no images',
      'error content/cats/photo.heic: Ignoring unsupported file type ".heic"',
    ]);
  });

  it('makes the CLI list the prompts and exit with 1', async () => {
    const { code, out, err } = await runCli([], root);
    assert.equal(code, 1, 'defaults to comparing with main');
    assert.match(out, /^Content changed compared with main:$/m);
    assert.match(out, /^ {2}changed {2}content\/cats\/pair\.txt$/m);
    assert.match(out, /^ {2}new {6}content\/cats\/rainy-cafe\.txt$/m);
    assert.match(
      err,
      /^error +content\/cats\/copycat\.png: Same image as content\/cats\/tabby\.png$/m,
    );
    assert.match(err, /✗ 14 problems to fix \(see CONTRIBUTING\.md\)\.$/);
  });
});

describe('check-contribution CLI', () => {
  let root;
  let fixture;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-contrib-cli-'));
    fixture = fixtureRepo(root, 'trunk');
    await fixture.write('cats/tabby.txt', 'Tabby');
    await fixture.write('cats/tabby.json', meta('Tabby'));
    await fixture.write('cats/tabby.png', await png(200, 0, 0));
    fixture.git('add', '.');
    fixture.git('commit', '--quiet', '-m', 'base');
  });

  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it('needs a base branch to compare with', async () => {
    const missing = await runCli([], root);
    assert.equal(missing.code, 2);
    assert.match(missing.err, /Cannot find origin\/main or main/);

    const unknown = await runCli(['--base', 'nope'], root);
    assert.equal(unknown.code, 2);
    assert.match(unknown.err, /^Cannot compare with "nope"/);
  });

  it('passes when content is unchanged or follows the rules', async () => {
    fixture.git('branch', 'main');
    assert.deepEqual(await runCli([], root), {
      code: 0,
      out: '✓ No changes under content/ compared with main.',
      err: '',
    });

    await fixture.write('cats/calico.txt', 'Calico');
    await fixture.write('cats/calico.json', meta('Calico'));
    await fixture.write('cats/calico-1.png', await png(0, 0, 200));
    const { code, out } = await runCli(['--base', 'main'], root);
    assert.equal(code, 0);
    assert.match(out, /^ {2}new {6}content\/cats\/calico\.txt$/m);
    assert.match(out, /✓ 1 changed prompt follows the contribution rules\.$/);
  });

  it('prints usage for --help and rejects unknown options', async () => {
    assert.deepEqual(await runCli(['--help'], root), { code: 0, out: USAGE, err: '' });
    const { code, err } = await runCli(['--nope'], root);
    assert.equal(code, 2);
    assert.match(err, /Unknown option '--nope'/);
  });
});
