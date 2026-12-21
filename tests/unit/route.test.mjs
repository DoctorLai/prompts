import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  defaultState,
  formatHash,
  galleryState,
  parseHash,
  promptPagePath,
} from '../../site/src/route.js';

describe('route', () => {
  it('parses an empty hash to the default gallery state', () => {
    assert.deepEqual(parseHash(''), defaultState());
    assert.deepEqual(parseHash('#/'), defaultState());
  });

  it('round-trips gallery and prompt states, including Unicode', () => {
    const states = [
      { ...defaultState(), q: '深夜 "night light"', tags: ['night', 'candid'], lang: 'zh-Hans' },
      { ...defaultState(), category: 'girl', sort: 'oldest', prompt: 'girl/12', image: 2 },
      { ...defaultState(), category: 'girl/photo/夜', prompt: 'girl/photo/夜/12' },
      { ...defaultState(), prompt: 'my cat/日本 #1', q: 'a&b=c' },
      { ...defaultState(), favorites: true, sort: 'title' },
    ];
    for (const state of states) assert.deepEqual(parseHash(formatHash(state)), state);
  });

  it('keeps URLs minimal: defaults and the first image are omitted', () => {
    assert.equal(formatHash(defaultState()), '#/');
    assert.equal(formatHash({ ...defaultState(), favorites: true }), '#/?favorites=1');
    assert.equal(formatHash({ prompt: 'girl/01', image: 0 }), '#/prompt/girl/01?image=1');
    assert.equal(formatHash({ prompt: 'girl/01', image: null }), '#/prompt/girl/01');
  });

  it('ignores invalid values', () => {
    const state = parseHash('#/?sort=bogus&image=3&tags=,a,,a');
    assert.equal(state.sort, 'relevance');
    assert.equal(state.image, null, 'image only applies to an open prompt');
    assert.deepEqual(state.tags, ['a']);
    assert.equal(parseHash('#/prompt/girl/01?image=0').image, null);
    assert.equal(parseHash('#/?favorites=yes').favorites, false);
  });

  it('opens prompts from Disqus links ("#!" and a comment anchor)', () => {
    const state = parseHash('#!/prompt/girl/%E6%B7%B1%E5%A4%9C#comment-6712');
    assert.deepEqual(state, { ...defaultState(), prompt: 'girl/深夜' });
    assert.equal(parseHash('#!/?q=night').q, 'night');
  });

  it('gives every prompt a static page address', () => {
    assert.equal(promptPagePath('girl/01'), 'p/girl/01/');
    assert.equal(promptPagePath('girl/深夜 #1'), 'p/girl/%E6%B7%B1%E5%A4%9C%20%231/');
  });

  it('galleryState drops the open prompt but keeps filters', () => {
    const state = { ...defaultState(), q: 'x', favorites: true, prompt: 'girl/01', image: 3 };
    assert.deepEqual(galleryState(state), { ...defaultState(), q: 'x', favorites: true });
  });
});
