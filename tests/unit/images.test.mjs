import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  THUMB,
  createCollage,
  createDerivatives,
  createSocialCard,
  mapLimit,
  readImageInfo,
} from '../../scripts/lib/images.mjs';

const blank = (width, height, background = '#6688aa') =>
  sharp({ create: { width, height, channels: 3, background } });

/** The color of one pixel of an encoded image, as [r, g, b]. */
async function pixel(file, x, y) {
  const { data } = await sharp(file)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return [...data.subarray(0, 3)];
}

const near = (actual, expected, tolerance = 24) =>
  actual.every((value, i) => Math.abs(value - expected[i]) <= tolerance);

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

describe('link preview images', () => {
  let dir;

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-cards-'));
  });

  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it('shows a portrait image whole, over a darkened copy of itself', async () => {
    const file = path.join(dir, 'portrait.png');
    await blank(300, 600, '#ffffff').png().toFile(file);
    const card = await createSocialCard(file, { cacheDir: path.join(dir, 'cache') });
    assert.deepEqual([card.width, card.height], [1200, 630]);
    // The image fills the full height in the middle; the sides show the dimmed background.
    assert.ok(near(await pixel(card.file, 600, 5), [255, 255, 255]));
    assert.ok(near(await pixel(card.file, 20, 315), [128, 128, 128], 40));
  });

  it('puts the newest images side by side', async () => {
    const files = [];
    for (const [name, color] of [
      ['red', '#ff0000'],
      ['blue', '#0000ff'],
    ]) {
      files.push(path.join(dir, `${name}.png`));
      await blank(400, 400, color).png().toFile(files.at(-1));
    }
    const collage = await createCollage(files, { cacheDir: path.join(dir, 'cache') });
    assert.deepEqual([collage.width, collage.height], [1200, 630]);
    assert.ok(near(await pixel(collage.file, 300, 315), [255, 0, 0]));
    assert.ok(near(await pixel(collage.file, 900, 315), [0, 0, 255]));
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

  it('waits for in-flight tasks before reporting a failure', async () => {
    let finished = false;
    await assert.rejects(
      mapLimit([0, 1], 2, async (index) => {
        if (index === 0) throw new Error('Task failed');
        await new Promise((resolve) => setTimeout(resolve, 10));
        finished = true;
      }),
      /Task failed/,
    );
    assert.equal(finished, true);
  });
});
