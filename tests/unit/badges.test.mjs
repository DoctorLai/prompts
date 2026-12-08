import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { USAGE, createBadges, languageShare, main } from '../../scripts/badges.mjs';

describe('languageShare', () => {
  it('returns the percentage of one language, or null without code', () => {
    assert.equal(languageShare({ JavaScript: 750, CSS: 200, HTML: 50 }, 'JavaScript'), 75);
    assert.equal(languageShare({ CSS: 10 }, 'JavaScript'), 0);
    assert.equal(languageShare({}, 'JavaScript'), null);
  });
});

describe('createBadges', () => {
  it('describes the JavaScript share and the size of the collection', () => {
    const stats = { prompts: 16, images: 24, locales: 25 };
    const badges = createBadges({ languages: { JavaScript: 2, CSS: 1 }, ...stats });
    assert.deepEqual(badges['javascript.json'], {
      schemaVersion: 1,
      label: 'JavaScript',
      message: '66.7%',
      color: 'f1e05a',
      namedLogo: 'javascript',
    });
    const messages = Object.values(badges).map((badge) => badge.message);
    assert.deepEqual(messages, ['66.7%', '16', '24', '25']);
    assert.equal(createBadges({ languages: {}, ...stats })['javascript.json'].message, 'n/a');
  });
});

describe('badges CLI', () => {
  let root;
  let output;
  const run = (argv) => {
    output = { log: [], error: [] };
    return main(argv, {
      root,
      cwd: root,
      log: (line) => output.log.push(line),
      error: (line) => output.error.push(line),
    });
  };
  const readBadge = async (file) =>
    JSON.parse(await fs.readFile(path.join(root, 'out', file), 'utf8'));

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-badges-'));
    const content = path.join(root, 'content', 'girl');
    await fs.mkdir(content, { recursive: true });
    await fs.writeFile(path.join(content, '01.txt'), 'A prompt');
    await fs.writeFile(path.join(content, '01-1.png'), '');
    await fs.writeFile(path.join(content, '01-2.png'), '');
    await fs.writeFile(path.join(content, '02.txt'), 'Another prompt');
    await fs.writeFile(path.join(root, 'languages.json'), '{"JavaScript": 900, "CSS": 100}');
  });

  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it('writes the badges', async () => {
    assert.equal(await run(['--languages', 'languages.json', '--out', 'out']), 0);
    assert.deepEqual(output.log, ['✓ Wrote 4 badges to out/']);
    assert.equal((await readBadge('javascript.json')).message, '90.0%');
    assert.equal((await readBadge('prompts.json')).message, '2');
    assert.equal((await readBadge('images.json')).message, '2');
    assert.equal((await readBadge('ui-languages.json')).message, '25');
  });

  it('rejects missing and malformed language statistics', async () => {
    assert.equal(await run([]), 2);
    assert.match(output.error[0], /--languages is required/);
    assert.equal(await run(['--bogus']), 2);
    assert.equal(await run(['--languages', 'missing.json']), 1);
    await fs.writeFile(path.join(root, 'bad.json'), '{"JavaScript": "a lot"}');
    assert.equal(await run(['--languages', 'bad.json']), 1);
    assert.match(output.error[0], /must map language names to byte counts/);
  });

  it('prints usage for --help', async () => {
    assert.equal(await run(['--help']), 0);
    assert.deepEqual(output.log, [USAGE]);
  });
});
