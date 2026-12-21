import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { cleanPromptText, pairImages, scanContent } from '../../scripts/lib/content.mjs';
import { Diagnostics } from '../../scripts/lib/diagnostics.mjs';

describe('cleanPromptText', () => {
  it('normalizes BOM, line endings, trailing spaces and blank-line runs', () => {
    assert.equal(
      cleanPromptText('\uFEFF  first  \r\n\r\n\r\n\r\nsecond\u3000\r\nthird\n\n'),
      'first\n\nsecond\nthird',
    );
  });
});

describe('pairImages', () => {
  it('pairs exact, numbered and labeled images in natural order', () => {
    const { byPrompt, orphans } = pairImages(
      ['08', '12', 'night', 'night-kitchen'],
      [
        '12-10.jpg',
        '12-2.jpg',
        '12.png',
        '08-grok.jpg',
        'night-kitchen-2.jpg',
        'night.png',
        'cat.png',
        '120.png',
      ],
    );
    assert.deepEqual(
      byPrompt.get('12').map((i) => i.file),
      ['12.png', '12-2.jpg', '12-10.jpg'],
    );
    assert.deepEqual(byPrompt.get('08'), [{ file: '08-grok.jpg', label: 'grok' }]);
    assert.deepEqual(byPrompt.get('night-kitchen'), [{ file: 'night-kitchen-2.jpg', label: '2' }]);
    assert.deepEqual(byPrompt.get('night'), [{ file: 'night.png', label: '' }]);
    assert.deepEqual(orphans, ['cat.png', '120.png']);
  });
});

describe('scanContent', () => {
  let dir;
  const diagnostics = new Diagnostics();
  let categories;

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-content-'));
    const write = async (file, data = '') => {
      await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
      await fs.writeFile(path.join(dir, file), data);
    };
    await write('portraits/_category.json', '{"title": "Portraits", "description": "Faces"}');
    await write('portraits/a.txt', 'Prompt A');
    await write(
      'portraits/a.json',
      '{"title": "A", "tags": ["Night Scene", "night-scene"], "cover": "a-2.png"}',
    );
    await write('portraits/a-1.png');
    await write('portraits/a-2.png');
    await write('portraits/b.txt', 'Prompt B');
    await write('portraits/b.json', '{"titel": "typo"}');
    await write('portraits/empty.txt', '  \n ');
    await write('portraits/stray.png');
    await write('portraits/lonely.json', '{}');
    await write('portraits/notes.docx');
    await write('portraits/nested/c.txt', 'nested');
    await write('portraits/nested/c.png');
    await write('portraits/nested/deeper/_category.json', '{"title": "Deeper still"}');
    await write('portraits/nested/deeper/d.txt', 'deeper');
    await write('portraits/nested/deeper/d.png');
    await write('portraits/unused/deeper/readme.md');
    await write('portraits/_drafts/draft.txt', 'not published');
    await write('portraits/.DS_Store');
    await write('landscapes/alps/peak.txt', 'In a folder without prompts of its own');
    await write('landscapes/alps/peak.json', '{"cover": "peak-2.png"}');
    await write('landscapes/alps/peak.png');
    await write('README.md', '# notes');
    await write('loose.txt', 'not in a category');
    await write('empty-category/readme.md');
    categories = await scanContent(dir, diagnostics, {
      displayPath: (p) => path.relative(dir, p).split(path.sep).join('/'),
    });
  });

  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it('reads categories, prompts, metadata and cover order', () => {
    const category = categories.find(({ id }) => id === 'portraits');
    assert.equal(category.title, 'Portraits');
    assert.equal(category.description, 'Faces');
    assert.deepEqual(
      category.prompts.map((p) => p.slug),
      ['a', 'b'],
    );
    const [a] = category.prompts;
    assert.equal(a.text, 'Prompt A');
    assert.deepEqual(a.meta, { title: 'A', tags: ['night-scene'], cover: 'a-2.png' });
    assert.deepEqual(
      a.images.map((i) => i.file),
      ['a-2.png', 'a-1.png'],
    );
  });

  it('reads nested folders as categories, each after the folder enclosing it', () => {
    assert.deepEqual(
      categories.map(({ id, parent, title, prompts }) => [
        id,
        parent,
        title,
        prompts.map((p) => p.slug),
      ]),
      [
        ['landscapes', null, 'Landscapes', []],
        ['landscapes/alps', 'landscapes', 'Alps', ['peak']],
        ['portraits', null, 'Portraits', ['a', 'b']],
        ['portraits/nested', 'portraits', 'Nested', ['c']],
        ['portraits/nested/deeper', 'portraits/nested', 'Deeper still', ['d']],
      ],
    );
    const [deeper] = categories.at(-1).prompts;
    assert.equal(deeper.textPath, path.join(dir, 'portraits', 'nested', 'deeper', 'd.txt'));
    assert.deepEqual(
      deeper.images.map((i) => i.path),
      [path.join(dir, 'portraits', 'nested', 'deeper', 'd.png')],
    );
  });

  it('reports every content problem with its file', () => {
    const found = diagnostics.items.map(({ level, file }) => `${level} ${file}`).sort();
    // A folder without prompts anywhere inside is reported once, not once per sub-folder.
    assert.deepEqual(found, [
      'error portraits/b.json',
      'error portraits/empty.txt',
      'warning empty-category',
      'warning landscapes/alps/peak.txt',
      'warning loose.txt',
      'warning portraits/b.txt',
      'warning portraits/lonely.json',
      'warning portraits/notes.docx',
      'warning portraits/stray.png',
      'warning portraits/unused',
    ]);
    assert.ok(
      diagnostics.items.some(({ message }) => message === 'Cover image "peak-2.png" not found'),
    );
  });

  it('reports a missing content folder', async () => {
    const missing = new Diagnostics();
    const result = await scanContent(path.join(dir, 'nope'), missing, {
      displayPath: () => 'nope',
    });
    assert.deepEqual(result, []);
    assert.deepEqual(missing.errors, [
      { level: 'error', message: 'Content directory not found', file: 'nope' },
    ]);
  });
});
