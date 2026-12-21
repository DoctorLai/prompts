import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { describe, it } from 'vitest';
import { loadChineseMaps } from '../../scripts/lib/chinese.mjs';
import { Diagnostics } from '../../scripts/lib/diagnostics.mjs';
import {
  CATEGORY_FIELDS,
  LANGUAGES,
  PROMPT_FIELDS,
  detectLanguage,
  extractAspectRatio,
  validateCategoryMeta,
  validatePromptMeta,
} from '../../scripts/lib/metadata.mjs';

const readSchema = async (name) =>
  JSON.parse(await fs.readFile(new URL(`../../schema/${name}`, import.meta.url), 'utf8'));

describe('validatePromptMeta', () => {
  it('keeps valid fields and normalizes tags and titles', () => {
    const diagnostics = new Diagnostics();
    const meta = validatePromptMeta(
      { title: '  Two   words ', tags: ['Night Scene', 'night_scene', 'B&W'], date: '2026-01-31' },
      'x.json',
      diagnostics,
    );
    assert.deepEqual(meta, {
      title: 'Two words',
      tags: ['night-scene', 'b&w'],
      date: '2026-01-31',
    });
    assert.equal(diagnostics.items.length, 0);
  });

  it('reports unknown fields and invalid values', () => {
    const diagnostics = new Diagnostics();
    const meta = validatePromptMeta(
      { tag: ['x'], title: '', tags: 'x', date: '2026-13-45', source: 'ftp://x', language: 'fr' },
      'x.json',
      diagnostics,
    );
    assert.deepEqual(meta, {});
    assert.equal(diagnostics.errors.length, 6);
  });

  it('rejects metadata that is not an object, and titles and tags over the length limits', () => {
    const diagnostics = new Diagnostics();
    assert.deepEqual(validatePromptMeta(['x'], 'a.json', diagnostics), {});
    assert.deepEqual(validateCategoryMeta('x', '_category.json', diagnostics), {});
    const meta = validatePromptMeta(
      { title: 't'.repeat(121), tags: ['ok', 'x'.repeat(41)] },
      'b.json',
      diagnostics,
    );
    assert.deepEqual(meta, { tags: ['ok'] });
    assert.deepEqual(
      diagnostics.errors.map(({ message }) => message),
      [
        'Metadata must be a JSON object',
        'Category metadata must be a JSON object',
        '"title" is longer than 120 characters',
        `Tag "${'x'.repeat(41)}" is longer than 40 characters`,
      ],
    );
  });

  it('rejects calendar dates that would roll into the next month', () => {
    for (const date of ['2026-02-29', '2026-02-31', '2026-04-31']) {
      const diagnostics = new Diagnostics();
      assert.deepEqual(validatePromptMeta({ date }, 'x.json', diagnostics), {});
      assert.equal(diagnostics.errors.length, 1, date);
    }
    const diagnostics = new Diagnostics();
    assert.deepEqual(validatePromptMeta({ date: '2024-02-29' }, 'x.json', diagnostics), {
      date: '2024-02-29',
    });
    assert.equal(diagnostics.errors.length, 0);
  });

  it('requires a valid web URL for source links', () => {
    for (const source of ['https://', 'https://not a host/example', 'http://[invalid]']) {
      const diagnostics = new Diagnostics();
      assert.deepEqual(validatePromptMeta({ source }, 'x.json', diagnostics), {});
      assert.equal(diagnostics.errors.length, 1, source);
    }
    for (const source of ['http://example.com/prompt', 'HTTPS://example.com/prompt?q=1#credit']) {
      const diagnostics = new Diagnostics();
      assert.deepEqual(validatePromptMeta({ source }, 'x.json', diagnostics), { source });
      assert.equal(diagnostics.errors.length, 0);
    }
  });
});

describe('schemas', () => {
  it('match the fields accepted by the build', async () => {
    const prompt = await readSchema('prompt.schema.json');
    const category = await readSchema('category.schema.json');
    assert.deepEqual(Object.keys(prompt.properties).sort(), [...PROMPT_FIELDS].sort());
    assert.deepEqual(Object.keys(category.properties).sort(), [...CATEGORY_FIELDS].sort());
    assert.deepEqual(prompt.properties.language.enum, LANGUAGES);
  });
});

describe('detectLanguage', () => {
  const { t2s, simplifiedOnly } = loadChineseMaps();
  const detect = (text) => detectLanguage(text, t2s, simplifiedOnly);

  it('tells English, Simplified, Traditional, Japanese and Korean apart', () => {
    assert.equal(detect('Ultra-realistic editorial portrait, 85mm lens'), 'en');
    assert.equal(detect('写实摄影风格，一名年轻女性坐在台阶上，神情安静'), 'zh-Hans');
    assert.equal(detect('寫實攝影風格，一名年輕女性坐在臺階上，神情安靜'), 'zh-Hant');
    assert.equal(detect('写真風の超高画質な画像、オフィスで働く女性'), 'ja');
    assert.equal(detect('사실적인 사진 스타일, 카페에 앉아 있는 여성'), 'ko');
  });

  it('treats Chinese prompts with an English negative prompt as Chinese', () => {
    const text = `超写实真人时尚摄影，成年年轻女性，黑色极简室内背景，柔和侧光。
negative prompt: low quality, blurry, extra fingers, bad hands, bad anatomy, plastic skin`;
    assert.equal(detect(text), 'zh-Hans');
  });
});

describe('extractAspectRatio', () => {
  it('finds well-known ratios in prose', () => {
    assert.equal(extractAspectRatio('9:16 竖版，真实 iPhone'), '9:16');
    assert.equal(extractAspectRatio('寫實攝影風格，4：5 直式構圖'), '4:5');
    assert.equal(extractAspectRatio('composition, approximately 2:3.'), '2:3');
  });

  it('ignores times, decimals and unknown ratios', () => {
    assert.equal(extractAspectRatio('at 10:30 pm, zoom 1:1.5, ratio 7:5'), null);
  });
});
