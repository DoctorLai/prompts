import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { THUMB, createDerivatives, mapLimit, readImageInfo } from '../../scripts/lib/images.mjs';

const blank = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: '#6688aa' } });

describe('readImageInfo', () => {
  it('reports the displayed size of EXIF-rotated photos', async () => {
    const photo = await blank(40, 20).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    assert.deepEqual(await readImageInfo(photo), { width: 20, height: 40, format: 'jpeg' });
  });
});

describe('createDerivatives', () => {
  let dir;

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-images-'));
  });

  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it('keeps GIFs as they are (they may be animated) but still makes a thumbnail', async () => {
    const file = path.join(dir, 'anim.gif');
    await blank(64, 48).gif().toFile(file);
    const result = await createDerivatives(file, { cacheDir: path.join(dir, 'cache') });
    assert.equal(result.format, 'gif');
    assert.equal(result.display, null);
    assert.deepEqual([result.thumb.width, result.thumb.height], [THUMB.width, THUMB.height]);
  });

  it('reuses cached derivatives instead of rendering them again', async () => {
    const file = path.join(dir, 'photo.png');
    await blank(1800, 1200).png().toFile(file);
    const cacheDir = path.join(dir, 'cache');
    const first = await createDerivatives(file, { cacheDir });
    const before = (await fs.stat(first.thumb.file)).mtimeMs;
    const second = await createDerivatives(file, { cacheDir });
    assert.equal(second.thumb.file, first.thumb.file);
    assert.equal((await fs.stat(second.thumb.file)).mtimeMs, before);
    assert.deepEqual([second.display.width, second.display.height], [1600, 1067]);
  });
});

describe('mapLimit', () => {
  it('runs at most `limit` tasks at once and keeps the input order', async () => {
    let running = 0;
    let peak = 0;
    const results = await mapLimit([30, 5, 15, 0, 10], 2, async (delay, index) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, delay));
      running -= 1;
      return index * 10;
    });
    assert.deepEqual(results, [0, 10, 20, 30, 40]);
    assert.equal(peak, 2);
  });
});
