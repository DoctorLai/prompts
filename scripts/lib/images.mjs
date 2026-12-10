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

/** Link previews in chat apps and social networks ("social cards"). */
export const CARD = { width: 1200, height: 630, quality: 80 };

const CARD_KEY = createHash('sha256')
  .update(JSON.stringify({ CARD, version: 1 }))
  .digest('hex')
  .slice(0, 6);

const digestOf = (...buffers) => {
  const hash = createHash('sha256');
  for (const buffer of buffers) hash.update(buffer);
  return hash.digest('hex').slice(0, 16);
};

const encodeCard = (image) => image.jpeg({ quality: CARD.quality, mozjpeg: true }).toBuffer();

/**
 * Create (or reuse from `cacheDir`) the link preview of an image: the whole image over a
 * blurred, darkened copy of itself, so portrait images fill the 1200×630 card uncropped.
 * @param {string} file
 * @param {{cacheDir: string}} options
 */
export async function createSocialCard(file, { cacheDir }) {
  const buffer = await fs.readFile(file);
  return cached(path.join(cacheDir, `${digestOf(buffer)}-c${CARD_KEY}.jpg`), async () => {
    const background = await sharp(buffer)
      .rotate()
      .resize(CARD.width, CARD.height, { fit: 'cover' })
      .blur(24)
      .modulate({ brightness: 0.5 })
      .toBuffer();
    const image = await sharp(buffer)
      .rotate()
      .resize(CARD.width, CARD.height, { fit: 'inside' })
      .toBuffer();
    return encodeCard(sharp(background).composite([{ input: image, gravity: 'centre' }]));
  });
}

/**
 * Create (or reuse) a 1200×630 collage of images side by side, the home page's link preview.
 * @param {string[]} files one or more images
 * @param {{cacheDir: string}} options
 */
export async function createCollage(files, { cacheDir }) {
  const buffers = await Promise.all(files.map((file) => fs.readFile(file)));
  return cached(path.join(cacheDir, `${digestOf(...buffers)}-h${CARD_KEY}.jpg`), async () => {
    const edges = buffers.map((_, i) => Math.round((i * CARD.width) / buffers.length));
    edges.push(CARD.width);
    const strips = await Promise.all(
      buffers.map(async (buffer, i) => ({
        input: await sharp(buffer)
          .rotate()
          .resize(edges[i + 1] - edges[i], CARD.height, {
            fit: 'cover',
            position: sharp.strategy.attention,
          })
          .toBuffer(),
        left: edges[i],
        top: 0,
      })),
    );
    const canvas = { width: CARD.width, height: CARD.height, channels: 3, background: '#0e1013' };
    return encodeCard(sharp({ create: canvas }).composite(strips));
  });
}

/** The background color of site/favicon.svg, which fills the edges of the full-bleed icons. */
const ICON_BACKGROUND = '#151a24';

/**
 * Render the icons for installing the site as an app from the SVG favicon (32×32 viewBox).
 * Maskable icons (and iOS, which rounds the corners itself and shows transparency as black) need
 * an opaque square with the mark inside the middle, so they are drawn on a solid background.
 * @param {string} svgFile
 * @returns {Promise<Record<string, Buffer>>} PNG files by name
 */
export async function createAppIcons(svgFile) {
  const svg = await fs.readFile(svgFile);
  const render = (size) =>
    sharp(svg, { density: Math.ceil((72 * size) / 32) })
      .resize(size, size)
      .png()
      .toBuffer();
  const fullBleed = async (size) =>
    sharp({ create: { width: size, height: size, channels: 3, background: ICON_BACKGROUND } })
      .composite([{ input: await render(Math.round(size * 0.68)), gravity: 'centre' }])
      .removeAlpha()
      .png()
      .toBuffer();
  return {
    'icon-192.png': await render(192),
    'icon-512.png': await render(512),
    'icon-maskable-512.png': await fullBleed(512),
    'apple-touch-icon.png': await fullBleed(180),
  };
}

/**
 * Run `task` over `items` with at most `limit` tasks in flight; results keep input order.
 * Wait for all workers before throwing so callers can safely clean up their output.
 */
export async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  };
  const settled = await Promise.allSettled(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  const failure = settled.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results;
}
