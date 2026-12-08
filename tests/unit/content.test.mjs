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
    await write('portraits/.DS_Store');
    await write('README.md', '# notes');
    await write('loose.txt', 'not in a category');
    await write('empty-category/readme.md');
    categories = await scanContent(dir, diagnostics, {
      displayPath: (p) => path.relative(dir, p).split(path.sep).join('/'),
    });
  });

  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it('reads categories, prompts, metadata and cover order', () => {
    assert.equal(categories.length, 1);
    const [category] = categories;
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

  it('reports every content problem with its file', () => {
    const found = diagnostics.items.map(({ level, file }) => `${level} ${file}`).sort();
    assert.deepEqual(found, [
      'error portraits/b.json',
      'error portraits/empty.txt',
      'warning empty-category',
      'warning loose.txt',
      'warning portraits/b.txt',
      'warning portraits/lonely.json',
      'warning portraits/nested',
      'warning portraits/notes.docx',
      'warning portraits/stray.png',
    ]);
  });
});
