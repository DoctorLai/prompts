import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/** Gallery card thumbnails: cropped to the card's 3:4 shape around the most salient region. */
export const THUMB = { width: 600, height: 800, quality: 72 };
/** Detail-view images: longest edge capped, never upscaled. */
export const DISPLAY = { size: 1600, quality: 82 };

// Part of every derivative's file name, so changing the settings invalidates cached files.
const SETTINGS_KEY = createHash('sha256')
  .update(JSON.stringify({ THUMB, DISPLAY, version: 1 }))
  .digest('hex')
  .slice(0, 6);

/**
 * Read dimensions (respecting EXIF orientation) and format without decoding pixels.
 * @param {string | Buffer} input
 */
export async function readImageInfo(input) {
  const meta = await sharp(input).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  return {
    width: rotated ? meta.height : meta.width,
    height: rotated ? meta.width : meta.height,
    format: meta.format,
  };
}

async function describe(file, data) {
  const meta = await sharp(data ?? file).metadata();
  const bytes = data ? data.length : (await fs.stat(file)).size;
  return { file, width: meta.width, height: meta.height, bytes };
}

/** Return a cached derivative, rendering (and atomically caching) it on a miss. */
async function cached(target, render) {
  try {
    return await describe(target);
  } catch {
    const data = await render();
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temporary = `${target}.${process.pid}.tmp`;
    await fs.writeFile(temporary, data);
    await fs.rename(temporary, target);
    return describe(target, data);
  }
}

/**
 * Create (or reuse from `cacheDir`) the thumbnail and display derivatives for one image.
 * `display` is null when the original is already the better choice (animated GIFs, or small
 * images where re-encoding would not save bytes).
 * @param {string} file original image
 * @param {{cacheDir: string}} options
 */
export async function createDerivatives(file, { cacheDir }) {
  const buffer = await fs.readFile(file);
  const digest = createHash('sha256').update(buffer).digest('hex').slice(0, 16);
  const info = await readImageInfo(buffer);

  const thumb = await cached(path.join(cacheDir, `${digest}-t${SETTINGS_KEY}.webp`), () =>
    sharp(buffer)
      .rotate()
      .resize(THUMB.width, THUMB.height, { fit: 'cover', position: sharp.strategy.attention })
      .webp({ quality: THUMB.quality })
      .toBuffer(),
  );

  let display = null;
  if (info.format !== 'gif') {
    display = await cached(path.join(cacheDir, `${digest}-d${SETTINGS_KEY}.webp`), () =>
      sharp(buffer)
        .rotate()
        .resize(DISPLAY.size, DISPLAY.size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: DISPLAY.quality })
        .toBuffer(),
    );
    const fitsAlready = Math.max(info.width, info.height) <= DISPLAY.size;
    if (fitsAlready && display.bytes >= buffer.length) display = null;
  }

  return { ...info, bytes: buffer.length, thumb, display };
}

/** Run `task` over `items` with at most `limit` tasks in flight; results keep input order. */
export async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
