import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { createCatalog, findMoved } from '../../site/src/catalog.js';
import { defaultState } from '../../site/src/route.js';

const prompt = (id, overrides) => ({
  id,
  category: id.slice(0, id.lastIndexOf('/')),
  slug: id.slice(id.lastIndexOf('/') + 1),
  title: id,
  text: '',
  tags: [],
  notes: null,
  model: null,
  language: 'zh-Hans',
  added: '2026-01-01T00:00:00Z',
  images: [],
  ...overrides,
});

const catalog = createCatalog({
  search: { t2s: ['寫實', '写实'] },
  prompts: [
    prompt('girl/01', {
      title: 'Portrait',
      text: '超寫實電影感肖像',
      tags: ['portrait', 'studio'],
      language: 'zh-Hant',
      added: '2026-01-03T00:00:00Z',
    }),
    prompt('girl/02', {
      title: 'Kitchen at night',
      text: '写实摄影，深夜厨房',
      tags: ['night', 'kitchen'],
      added: '2026-01-02T00:00:00Z',
    }),
    prompt('city/01', {
      title: 'Alley',
      text: 'Realistic street photo',
      tags: ['street', 'night'],
      language: 'en',
      added: '2026-01-01T00:00:00Z',
    }),
  ],
});

const search = (patch) => catalog.search({ ...defaultState(), ...patch });
const ids = (result) => result.results.map((entry) => entry.prompt.id);

describe('catalog.search', () => {
  it('matches Traditional and Simplified Chinese interchangeably', () => {
    assert.deepEqual(ids(search({ q: '写实', sort: 'oldest' })), ['girl/02', 'girl/01']);
    assert.deepEqual(ids(search({ q: '寫實', sort: 'oldest' })), ['girl/02', 'girl/01']);
  });

  it('sorts by newest when there is no query, and by relevance otherwise', () => {
    assert.deepEqual(ids(search({})), ['girl/01', 'girl/02', 'city/01']);
    assert.deepEqual(ids(search({ q: 'night' }))[0], 'girl/02', 'title match ranks first');
    assert.deepEqual(ids(search({ sort: 'title' })), ['city/01', 'girl/02', 'girl/01']);
  });

  it('combines tags with AND and counts facets without their own filter', () => {
    const result = search({ tags: ['night'], lang: 'en' });
    assert.deepEqual(ids(result), ['city/01']);
    assert.deepEqual(Object.fromEntries(result.facets.languages), { 'zh-Hans': 1, en: 1 });
    assert.deepEqual(Object.fromEntries(result.facets.categories), { city: 1 });
    assert.deepEqual(Object.fromEntries(result.facets.tags), { street: 1, night: 1 });
    assert.deepEqual(ids(search({ tags: ['night', 'kitchen'] })), ['girl/02']);
  });

  it('exposes the include terms for highlighting', () => {
    assert.deepEqual(search({ q: '寫實 -city' }).terms, ['写实']);
  });

  it('filters to favorites and counts favorites within the other filters', () => {
    const favorites = new Set(['girl/02', 'city/01']);
    const only = catalog.search({ ...defaultState(), favorites: true }, { favorites });
    assert.deepEqual(ids(only), ['girl/02', 'city/01']);
    assert.deepEqual(Object.fromEntries(only.facets.categories), { girl: 1, city: 1 });
    const chinese = catalog.search({ ...defaultState(), lang: 'zh-Hans' }, { favorites });
    assert.deepEqual([ids(chinese), chinese.facets.favorites], [['girl/02'], 1]);
    assert.equal(search({ favorites: true }).results.length, 0, 'no favorites saved');
  });
});

describe('catalog.search in nested categories', () => {
  const nested = createCatalog({
    prompts: [
      prompt('girl/01', { added: '2026-01-04T00:00:00Z' }),
      prompt('girl/photo/02', { language: 'en', added: '2026-01-03T00:00:00Z' }),
      prompt('girl/photo/night/03', { added: '2026-01-02T00:00:00Z' }),
      // Starts like "girl" but is not inside it.
      prompt('girls/04', { added: '2026-01-01T00:00:00Z' }),
    ],
  });
  const searchNested = (patch) => nested.search({ ...defaultState(), ...patch });

  it('includes the sub-folders of a category', () => {
    assert.deepEqual(ids(searchNested({ category: 'girl' })), [
      'girl/01',
      'girl/photo/02',
      'girl/photo/night/03',
    ]);
    assert.deepEqual(ids(searchNested({ category: 'girl/photo' })), [
      'girl/photo/02',
      'girl/photo/night/03',
    ]);
    assert.deepEqual(ids(searchNested({ category: 'girl/photo/night' })), ['girl/photo/night/03']);
  });

  it('counts every prompt in each category that encloses it', () => {
    const result = searchNested({ category: 'girl/photo', lang: 'zh-Hans' });
    assert.deepEqual(ids(result), ['girl/photo/night/03']);
    assert.deepEqual(Object.fromEntries(result.facets.categories), {
      girl: 2,
      'girl/photo': 1,
      'girl/photo/night': 1,
      girls: 1,
    });
  });
});

describe('catalog.related', () => {
  const { related } = createCatalog({
    prompts: [
      prompt('a/1', { tags: ['x', 'y'] }),
      prompt('a/2', { tags: ['x'], added: '2026-01-05T00:00:00Z' }),
      prompt('a/3', { tags: ['x'], added: '2026-01-02T00:00:00Z' }),
      prompt('b/1', { tags: ['x', 'y', 'z'] }),
      prompt('b/2', { tags: ['x'], added: '2026-01-09T00:00:00Z' }),
      prompt('a/4', { tags: ['w'] }),
    ],
  });
  const relatedIds = (id, limit) => related(id, limit).map((entry) => entry.prompt.id);

  it('ranks by shared tags, then the same category, then the newest', () => {
    // b/1 shares 2 of 3 tags; the others 1 of 2, a/2 and a/3 in the same category.
    assert.deepEqual(relatedIds('a/1'), ['b/1', 'a/2', 'a/3', 'b/2']);
    assert.deepEqual(relatedIds('a/1', 2), ['b/1', 'a/2']);
  });

  it('prefers the closest nested category', () => {
    const nested = createCatalog({
      prompts: [
        prompt('a/x/1', { tags: ['t'] }),
        prompt('b/4', { tags: ['t'], added: '2026-01-09T00:00:00Z' }),
        prompt('a/5', { tags: ['t'], added: '2026-01-08T00:00:00Z' }),
        prompt('a/y/3', { tags: ['t'], added: '2026-01-07T00:00:00Z' }),
        prompt('a/x/2', { tags: ['t'], added: '2026-01-02T00:00:00Z' }),
      ],
    });
    // Same folder first, then the rest of "a" (newest first), then other categories.
    assert.deepEqual(
      nested.related('a/x/1').map((entry) => entry.prompt.id),
      ['a/x/2', 'a/5', 'a/y/3', 'b/4'],
    );
  });

  it('leaves out prompts without a shared tag', () => {
    assert.deepEqual(relatedIds('a/4'), []);
    assert.deepEqual(relatedIds('missing'), []);
  });
});

describe('findMoved', () => {
  const prompts = [prompt('girl/photo/home/12'), prompt('girl/art/01'), prompt('city/01')];

  it('finds the only prompt with the name of a moved one', () => {
    assert.equal(findMoved(prompts, 'girl/12'), prompts[0]);
  });

  it('finds nothing when no prompt, or more than one, has that name', () => {
    assert.equal(findMoved(prompts, 'girl/01'), undefined);
    assert.equal(findMoved(prompts, 'girl/13'), undefined);
  });
});
