import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  createNormalizer,
  findRanges,
  makeSnippet,
  mergeRanges,
  parseQuery,
  scoreEntry,
} from '../../site/src/search.js';

const normalize = createNormalizer(['寫實攝為', '写实摄为']);

describe('createNormalizer', () => {
  it('lowercases, folds full-width ASCII and maps Traditional to Simplified', () => {
    assert.equal(normalize('iPhone ＡＢＣ１２３　寫實攝影'), 'iphone abc123 写实摄影');
  });

  it('never changes the length, so highlight offsets stay valid', () => {
    for (const text of ['İstanbul ß', 'emoji 😀 ok', '寫實 ＦＵＬＬ　WIDTH']) {
      assert.equal(normalize(text).length, text.length, text);
    }
  });
});

describe('parseQuery', () => {
  it('supports quoted phrases, exclusions and de-duplication', () => {
    assert.deepEqual(
      parseQuery('Kitchen "night light" -flash kitchen - “iPhone 手机”', normalize),
      {
        include: ['kitchen', 'night light', 'iphone 手机'],
        exclude: ['flash'],
      },
    );
  });

  it('normalizes Traditional query terms', () => {
    assert.deepEqual(parseQuery('寫實', normalize).include, ['写实']);
  });
});

describe('scoreEntry', () => {
  const entry = {
    nTitle: 'midnight kitchen',
    nTags: ['night', 'kitchen'],
    nExtra: 'girl/night-kitchen',
    nText: '深夜厨房，冰箱灯',
  };

  it('requires every included term to match somewhere', () => {
    assert.ok(scoreEntry(entry, { include: ['kitchen', '冰箱'], exclude: [] }) > 0);
    assert.equal(scoreEntry(entry, { include: ['kitchen', 'office'], exclude: [] }), -1);
  });

  it('rejects entries matching an excluded term', () => {
    assert.equal(scoreEntry(entry, { include: ['kitchen'], exclude: ['冰箱'] }), -1);
  });

  it('ranks title matches above body matches', () => {
    const titleHit = scoreEntry(entry, { include: ['midnight'], exclude: [] });
    const bodyHit = scoreEntry(entry, { include: ['厨房'], exclude: [] });
    assert.ok(titleHit > bodyHit);
  });
});

describe('findRanges / mergeRanges', () => {
  it('finds every occurrence and merges overlapping or touching ranges', () => {
    assert.deepEqual(findRanges('abcabc', ['bc', 'ca']), [[1, 6]]);
    assert.deepEqual(
      mergeRanges([
        [5, 7],
        [0, 2],
        [2, 3],
      ]),
      [
        [0, 3],
        [5, 7],
      ],
    );
  });
});

describe('makeSnippet', () => {
  const text = `${'a'.repeat(100)}MATCH${'b'.repeat(100)}`;

  it('returns short texts whole, with line breaks flattened', () => {
    assert.deepEqual(makeSnippet('line one\nline two', [[5, 8]], 50), {
      text: 'line one line two',
      ranges: [[5, 8]],
      clippedStart: false,
      clippedEnd: false,
    });
  });

  it('windows long texts around the first match and shifts the ranges', () => {
    const snippet = makeSnippet(text, [[100, 105]], 40);
    assert.equal(snippet.text.length, 40);
    assert.ok(snippet.clippedStart && snippet.clippedEnd);
    const [[start, end]] = snippet.ranges;
    assert.equal(snippet.text.slice(start, end), 'MATCH');
  });

  it('does not split surrogate pairs at the window edges', () => {
    const emoji = '😀'.repeat(50);
    const snippet = makeSnippet(emoji, [[51, 53]], 21);
    assert.doesNotMatch(snippet.text, /^[\udc00-\udfff]|[\ud800-\udbff]$/);
  });
});
