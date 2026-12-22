import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { USAGE, main } from '../../scripts/build.mjs';
import { assertSafeOutDir, build } from '../../scripts/lib/build.mjs';

const siteDir = fileURLToPath(new URL('../../site', import.meta.url));

async function makeImage(file, width, height) {
  await sharp({ create: { width, height, channels: 3, background: '#3366aa' } })
    .png()
    .toFile(file);
}

describe('build', () => {
  let root;
  let outDir;
  let result;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-build-'));
    outDir = path.join(root, 'dist');
    const content = path.join(root, 'content', 'girl');
    await fs.mkdir(content, { recursive: true });
    await fs.writeFile(
      path.join(root, 'site.config.json'),
      JSON.stringify({
        title: 'Test <Prompts>',
        repository: 'https://github.com/o/r/',
        url: 'https://example.com/prompts',
        buyMeACoffee: 'https://buymeacoffee.com/test',
        disqus: 'test-forum_1',
      }),
    );
    await fs.writeFile(path.join(content, '01.txt'), '寫實攝影風格，4:5 直式構圖。');
    await fs.writeFile(path.join(content, '01.json'), '{"tags": ["street"], "date": "2026-02-03"}');
    await makeImage(path.join(content, '01-1.png'), 300, 400);
    await makeImage(path.join(content, '01-2.png'), 2400, 1200);
    await fs.writeFile(path.join(content, 'night-kitchen.txt'), 'A late night kitchen, 9:16');
    await fs.writeFile(path.join(root, 'PRIVACY.md'), '# Privacy\n\nSee [the guide](README.md).');
    result = await build({ root, siteDir, outDir, cacheDir: path.join(root, '.cache') });
  });

  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it('writes a complete index', async () => {
    assert.equal(result.diagnostics.errors.length, 0);
    const index = JSON.parse(await fs.readFile(path.join(outDir, 'data', 'index.json'), 'utf8'));
    assert.equal(index.version, 1);
    // Not a git repository: the build date stands in for the version.
    assert.match(index.build.version, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual([index.build.commit, index.build.sha], [null, null]);
    assert.equal(index.site.title, 'Test <Prompts>');
    assert.equal(index.site.repository, 'https://github.com/o/r');
    assert.equal(index.site.buyMeACoffee, 'https://buymeacoffee.com/test');
    assert.equal(index.site.url, 'https://example.com/prompts/');
    assert.equal(index.site.disqus, 'test-forum_1');
    assert.deepEqual(index.categories, [
      { id: 'girl', parent: null, title: 'Girl', description: '', count: 2 },
    ]);
    assert.deepEqual(index.tags, [{ id: 'street', count: 1 }]);

    const [first, second] = index.prompts;
    assert.equal(first.id, 'girl/01');
    assert.equal(first.title, 'Girl #01');
    assert.equal(first.language, 'zh-Hant');
    assert.equal(first.aspectRatio, '4:5');
    assert.equal(first.added, '2026-02-03T00:00:00.000Z');
    assert.equal(first.path, 'content/girl/01.txt');
    assert.equal(second.title, 'Night kitchen');
    assert.equal(second.language, 'en');
    assert.deepEqual(second.images, []);

    // The shipped Traditional -> Simplified map covers the corpus characters.
    const [from, to] = index.search.t2s;
    assert.equal(to[from.indexOf('寫')], '写');
  });

  it('publishes originals plus thumbnail and display derivatives', async () => {
    const index = JSON.parse(await fs.readFile(path.join(outDir, 'data', 'index.json'), 'utf8'));
    const [small, large] = index.prompts[0].images;
    assert.deepEqual(
      [small.file, small.label, small.width, small.height],
      ['01-1.png', '1', 300, 400],
    );
    assert.deepEqual([large.display.width, large.display.height], [1600, 800], 'capped at 1600px');
    assert.deepEqual([small.thumb.width, small.thumb.height], [600, 800]);
    for (const src of [small.src, small.thumb.src, small.display.src, large.display.src]) {
      await fs.access(path.join(outDir, decodeURIComponent(src)));
    }
  });

  it('fills the HTML template and fingerprints the assets folder', async () => {
    const html = await fs.readFile(path.join(outDir, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /%(ASSETS|BUILD|TITLE|DESCRIPTION)%|<!--%PROMPTS%-->/);
    assert.match(html, /<title>Test &lt;Prompts&gt;<\/title>/);
    assert.match(html, /<meta name="keywords" content="street" \/>/);
    // Every prompt is listed for browsers and search engines that do not run the app.
    assert.match(html, /<noscript>[^]*href="p\/girl\/night-kitchen\/"[^]*href="p\/girl\/01\/"/);
    const assets = html.match(/src="(assets\/[0-9a-f]{10})\/main\.js"/)?.[1];
    assert.ok(assets, 'main.js is referenced from a hashed folder');
    await fs.access(path.join(outDir, assets, 'styles.css'));
    await fs.access(path.join(outDir, 'favicon.svg'));
    await fs.access(path.join(outDir, 'lang', 'zh-TW.json'));
  });

  it('inserts configuration text literally without interpreting replacement tokens', async () => {
    const configuredRoot = path.join(root, 'literal-config');
    await fs.mkdir(path.join(configuredRoot, 'content'), { recursive: true });
    await fs.writeFile(
      path.join(configuredRoot, 'site.config.json'),
      JSON.stringify({
        title: 'Gallery $$ $& %DESCRIPTION%',
        description: 'Keep $$ and $& and %TITLE% literally',
      }),
    );
    const { diagnostics } = await build({ root: configuredRoot, siteDir });
    assert.equal(diagnostics.errors.length, 0);
    const html = await fs.readFile(path.join(configuredRoot, 'dist', 'index.html'), 'utf8');
    assert.ok(html.includes('<title>Gallery $$ $&amp; %DESCRIPTION%</title>'));
    assert.ok(html.includes('<span class="brand-name">Gallery $$ $&amp; %DESCRIPTION%</span>'));
    assert.ok(
      html.includes('name="description" content="Keep $$ and $&amp; and %TITLE% literally"'),
    );
    assert.ok(html.includes('property="og:title" content="Gallery $$ $&amp; %DESCRIPTION%"'));
  });

  it('writes a page with a link preview for every prompt', async () => {
    const read = (file) => fs.readFile(path.join(outDir, file), 'utf8');
    const sizeOf = async (src) => {
      const { width, height } = await sharp(path.join(outDir, src)).metadata();
      return [width, height];
    };
    const page = await read('p/girl/01/index.html');
    assert.match(page, /<title>Girl #01 · Test &lt;Prompts&gt;<\/title>/);
    assert.match(
      page,
      /<link rel="stylesheet" href="\.\.\/\.\.\/\.\.\/assets\/[0-9a-f]{10}\/styles\.css" \/>/,
    );
    // The newest prompt comes first, as in the gallery.
    assert.match(page, /rel="prev" href="\.\.\/\.\.\/\.\.\/p\/girl\/night-kitchen\/"/);
    const card = page.match(
      /property="og:image" content="https:\/\/example\.com\/prompts\/(media\/cards\/[^"]+)"/,
    )?.[1];
    assert.ok(card, 'the page has a link preview image');
    assert.deepEqual(await sizeOf(card), [1200, 630]);

    // Without an image there is no preview image (and no "previous" page).
    const draft = await read('p/girl/night-kitchen/index.html');
    assert.doesNotMatch(draft, /og:image|rel="prev"/);
    assert.match(draft, /rel="next" href="\.\.\/\.\.\/\.\.\/p\/girl\/01\/"/);

    const home = await read('index.html');
    assert.doesNotMatch(home, /%HEAD%/);
    const collage = home.match(
      /property="og:image" content="https:\/\/example\.com\/prompts\/(media\/cards\/[^"]+)"/,
    )?.[1];
    assert.ok(collage, 'the gallery has a link preview image');
    assert.notEqual(collage, card);
    assert.deepEqual(await sizeOf(collage), [1200, 630]);
  });

  it('writes the sitemap, the feed, the app manifest and its icons', async () => {
    const read = (file) => fs.readFile(path.join(outDir, file), 'utf8');
    const locations = [...(await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)];
    assert.deepEqual(
      locations.map((match) => match[1]),
      [
        'https://example.com/prompts/',
        // The only documentation file here: the others are left out.
        'https://example.com/prompts/privacy/',
        'https://example.com/prompts/p/girl/night-kitchen/',
        'https://example.com/prompts/p/girl/01/',
      ],
    );
    assert.match(await read('privacy/index.html'), /<h1 id="privacy">Privacy<\/h1>/);
    assert.equal((await read('feed.xml')).match(/<entry>/g).length, 2);
    assert.match(await read('404.html'), /<title>Page not found · Test &lt;Prompts&gt;<\/title>/);

    const manifest = JSON.parse(await read('manifest.webmanifest'));
    assert.equal(manifest.name, 'Test <Prompts>');
    for (const icon of manifest.icons) {
      const { width, height } = await sharp(path.join(outDir, icon.src)).metadata();
      if (icon.sizes !== 'any') assert.equal(`${width}x${height}`, icon.sizes, icon.src);
    }
    const touch = await sharp(path.join(outDir, 'icons', 'apple-touch-icon.png')).metadata();
    assert.deepEqual([touch.width, touch.height, touch.hasAlpha], [180, 180, false]);
  });

  it('keeps the build id stable, but changes it when only a translation changes', async () => {
    const site = path.join(root, 'site-copy');
    await fs.cp(siteDir, site, { recursive: true });
    const buildIdOf = async (out) => {
      await build({ root, siteDir: site, outDir: out, cacheDir: path.join(root, '.cache') });
      const html = await fs.readFile(path.join(out, 'index.html'), 'utf8');
      return html.match(/data-build="([0-9a-f]+)"/)[1];
    };
    const first = await buildIdOf(path.join(root, 'out-a'));
    assert.equal(await buildIdOf(path.join(root, 'out-b')), first);
    const german = path.join(site, 'lang', 'de.json');
    await fs.writeFile(german, (await fs.readFile(german, 'utf8')).replace('Zufällig', 'Würfeln'));
    assert.notEqual(await buildIdOf(path.join(root, 'out-c')), first);
  });

  it('builds prompts in nested category folders', async () => {
    const nestedRoot = path.join(root, 'nested');
    const content = path.join(nestedRoot, 'content');
    const night = path.join(content, 'girl', 'photo', 'night');
    await fs.mkdir(night, { recursive: true });
    await fs.writeFile(path.join(content, 'girl', 'portrait.txt'), 'A portrait');
    await fs.writeFile(
      path.join(content, 'girl', 'photo', '_category.json'),
      '{"title": "Photography"}',
    );
    await fs.writeFile(path.join(night, '深夜.txt'), 'A late night kitchen');
    await makeImage(path.join(night, '深夜.png'), 30, 40);
    const out = path.join(nestedRoot, 'dist');
    const { diagnostics, index } = await build({
      root: nestedRoot,
      siteDir,
      outDir: out,
      cacheDir: path.join(root, '.cache'),
    });

    assert.equal(diagnostics.errors.length, 0);
    // Counts include the sub-folders, like the gallery's category filter.
    assert.deepEqual(index.categories, [
      { id: 'girl', parent: null, title: 'Girl', description: '', count: 2 },
      { id: 'girl/photo', parent: 'girl', title: 'Photography', description: '', count: 1 },
      { id: 'girl/photo/night', parent: 'girl/photo', title: 'Night', description: '', count: 1 },
    ]);
    const prompt = index.prompts.find((p) => p.slug === '深夜');
    assert.deepEqual(
      [prompt.id, prompt.category, prompt.path],
      ['girl/photo/night/深夜', 'girl/photo/night', 'content/girl/photo/night/深夜.txt'],
    );
    assert.equal(prompt.images[0].src, 'media/girl/photo/night/%E6%B7%B1%E5%A4%9C.png');
    await fs.access(path.join(out, decodeURIComponent(prompt.images[0].src)));
    const page = await fs.readFile(
      path.join(out, 'p', 'girl', 'photo', 'night', '深夜', 'index.html'),
      'utf8',
    );
    // Five folders below the site root.
    assert.match(page, /href="(\.\.\/){5}assets\/[0-9a-f]{10}\/styles\.css"/);
  });

  it('writes nothing when the content has errors', async () => {
    const broken = path.join(root, 'broken');
    await fs.mkdir(path.join(broken, 'girl'), { recursive: true });
    await fs.writeFile(path.join(broken, 'girl', 'x.txt'), 'text');
    await fs.writeFile(path.join(broken, 'girl', 'x.json'), '{ not json');
    const brokenOut = path.join(root, 'broken-dist');
    const { diagnostics, index } = await build({
      root,
      contentDir: broken,
      siteDir,
      outDir: brokenOut,
    });
    assert.equal(index, null);
    assert.equal(diagnostics.errors.length, 1);
    await assert.rejects(fs.access(brokenOut));
  });

  it('preserves the previous output when generating page assets fails', async () => {
    const incompleteSite = path.join(root, 'incomplete-site');
    await fs.cp(siteDir, incompleteSite, { recursive: true });
    await fs.rm(path.join(incompleteSite, 'favicon.svg'));
    const previousOut = path.join(root, 'previous-dist');
    await fs.mkdir(previousOut);
    await fs.writeFile(path.join(previousOut, 'index.html'), 'Previous build');

    await assert.rejects(
      build({
        root,
        siteDir: incompleteSite,
        outDir: previousOut,
        cacheDir: path.join(root, '.cache'),
      }),
      { code: 'ENOENT' },
    );
    assert.equal(await fs.readFile(path.join(previousOut, 'index.html'), 'utf8'), 'Previous build');
    assert.deepEqual(await fs.readdir(previousOut), ['index.html']);
  });

  it('restores the previous output if publishing the new build fails', async () => {
    const previousOut = path.join(root, 'rollback-dist');
    await fs.mkdir(previousOut);
    await fs.writeFile(path.join(previousOut, 'index.html'), 'Previous build');
    const failure = new Error('Cannot publish the new output');
    const rename = fs.rename;
    let failed = false;
    const mock = vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (to === previousOut && !failed) {
        failed = true;
        throw failure;
      }
      return rename(from, to);
    });
    try {
      await assert.rejects(
        build({ root, siteDir, outDir: previousOut, cacheDir: path.join(root, '.cache') }),
        failure,
      );
    } finally {
      mock.mockRestore();
    }
    assert.equal(await fs.readFile(path.join(previousOut, 'index.html'), 'utf8'), 'Previous build');
    assert.deepEqual(await fs.readdir(previousOut), ['index.html']);
  });

  it('retains a recoverable backup if publishing and restoration both fail', async () => {
    const previousOut = path.join(root, 'retained-dist');
    await fs.mkdir(previousOut);
    await fs.writeFile(path.join(previousOut, 'index.html'), 'Previous build');
    const publishError = new Error('Cannot publish the new output');
    const restoreError = new Error('Cannot restore the previous output');
    const rename = fs.rename;
    let attempts = 0;
    let backup;
    const mock = vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (to === previousOut) throw ++attempts === 1 ? publishError : restoreError;
      return rename(from, to);
    });
    try {
      await assert.rejects(
        build({ root, siteDir, outDir: previousOut, cacheDir: path.join(root, '.cache') }),
        (error) => {
          assert.ok(error instanceof AggregateError);
          assert.deepEqual(error.errors, [publishError, restoreError]);
          assert.equal(error.cause, restoreError);
          backup = error.message.match(/retained at (.+)$/)?.[1];
          assert.ok(backup, 'the error identifies the backup directory');
          return true;
        },
      );
    } finally {
      mock.mockRestore();
    }
    assert.equal(await fs.readFile(path.join(backup, 'index.html'), 'utf8'), 'Previous build');
  });

  it('rejects unsafe links and invalid third-party settings', async () => {
    const other = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-config-'));
    try {
      await fs.mkdir(path.join(other, 'content'));
      await fs.writeFile(
        path.join(other, 'site.config.json'),
        JSON.stringify({
          url: 'https://example.com/#/',
          repository: 'javascript:alert(1)//',
          buyMeACoffee: 'javascript:alert(1)',
          disqus: 'evil.example/x?',
          analyticsEnabled: 'false',
          adsenseEnabled: true,
          adsenseClientId: 'ca-pub-1234567890123456&extra=1',
        }),
      );
      const { diagnostics } = await build({ root: other, siteDir, check: true });
      assert.deepEqual(
        diagnostics.errors.map(({ message, file }) => `${file}: ${message}`),
        [
          'site.config.json: "analyticsEnabled" must be a boolean',
          'site.config.json: "repository" must be an https:// address',
          'site.config.json: "buyMeACoffee" must be an https:// address',
          'site.config.json: "url" must be an https:// address without "?" or "#"',
          'site.config.json: "disqus" must be a Disqus shortname: letters, digits, "-" and "_"',
          'site.config.json: "adsenseClientId" must be "ca-pub-" followed by 16 digits',
        ],
      );
    } finally {
      await fs.rm(other, { recursive: true, force: true });
    }
  });

  it('refuses output folders that overlap the sources', () => {
    const sources = [path.join(root, 'content'), siteDir];
    for (const bad of [
      root,
      path.dirname(root),
      path.join(root, 'content'),
      path.join(root, 'content', 'x'),
    ]) {
      assert.throws(() => assertSafeOutDir(bad, { root, sources }), /Refusing/, bad);
    }
    assert.doesNotThrow(() => assertSafeOutDir(outDir, { root, sources }));
  });
});

describe('build CLI', () => {
  let root;
  const run = async (argv, extra = {}) => {
    const out = [];
    const err = [];
    const code = await main(argv, {
      root,
      cwd: root,
      log: (line) => out.push(line),
      error: (line) => err.push(line),
      github: false,
      ...extra,
    });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-cli-'));
    const content = path.join(root, 'content', 'cats');
    await fs.mkdir(content, { recursive: true });
    await fs.symlink(siteDir, path.join(root, 'site'));
    await fs.writeFile(path.join(content, 'tabby.txt'), 'A tabby cat');
    await makeImage(path.join(content, 'tabby.png'), 30, 40);
    await fs.writeFile(path.join(content, 'draft.txt'), 'No image yet');
  });

  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it('validates without writing and reports warnings', async () => {
    const { code, out, err } = await run(['--check']);
    assert.equal(code, 0);
    assert.match(out, /^✓ Checked 2 prompts and 1 image in 1 category with 1 warning in /);
    assert.match(err, /warn +content\/cats\/draft\.txt: Prompt has no images/);
    await assert.rejects(fs.access(path.join(root, 'dist')));
  });

  it('fails on warnings with --strict and prints GitHub annotations in Actions', async () => {
    const { code, err } = await run(['--check', '--strict'], { github: true });
    assert.equal(code, 1);
    assert.match(err, /^::warning file=content\/cats\/draft\.txt::Prompt has no images$/m);
    assert.match(err, /1 warning, failing because of --strict/);
  });

  it('does not publish output when strict validation rejects warnings', async () => {
    for (const existing of [false, true]) {
      const output = path.join(root, existing ? 'strict-existing' : 'strict-new');
      if (existing) {
        await fs.mkdir(output);
        await fs.writeFile(path.join(output, 'index.html'), 'Previous build');
      }
      const { code, err } = await run(['--strict', '--out', output]);
      assert.equal(code, 1);
      assert.match(err, /1 warning, failing because of --strict/);
      if (existing) {
        assert.equal(await fs.readFile(path.join(output, 'index.html'), 'utf8'), 'Previous build');
        assert.deepEqual(await fs.readdir(output), ['index.html']);
      } else {
        await assert.rejects(fs.access(output));
      }
    }
  });

  it('builds into the requested folder', async () => {
    const { code, out } = await run(['--out', 'public']);
    assert.equal(code, 0);
    assert.match(out, /^✓ Built 2 prompts and 1 image in 1 category into public\/ with 1 warning/);
    await fs.access(path.join(root, 'public', 'index.html'));
  });

  it('writes nothing when the content has errors', async () => {
    await fs.writeFile(path.join(root, 'content', 'cats', 'tabby.json'), '{"titel": "typo"}');
    try {
      const { code, err } = await run(['--out', 'broken']);
      assert.equal(code, 1);
      assert.match(err, /Unknown metadata field "titel"/);
      assert.match(err, /✗ 1 error with 1 warning\. The output directory was not changed\./);
      await assert.rejects(fs.access(path.join(root, 'broken')));
    } finally {
      await fs.rm(path.join(root, 'content', 'cats', 'tabby.json'));
    }
  });

  it('keeps the previous build on an image failure and replaces it on success', async () => {
    const output = path.join(root, 'preserved');
    await fs.mkdir(output);
    await fs.writeFile(path.join(output, 'index.html'), 'Previous build');
    await fs.writeFile(path.join(output, 'stale.txt'), 'Old asset');
    const brokenImage = path.join(root, 'content', 'cats', 'tabby-2.png');
    await fs.writeFile(brokenImage, 'not a PNG');
    try {
      const { code, err } = await run(['--out', output]);
      assert.equal(code, 1);
      assert.equal(await fs.readFile(path.join(output, 'index.html'), 'utf8'), 'Previous build');
      assert.deepEqual((await fs.readdir(output)).sort(), ['index.html', 'stale.txt']);
      assert.match(err, /Cannot process image/);
      assert.match(err, /The output directory was not changed/);
    } finally {
      await fs.rm(brokenImage);
    }
    const { code } = await run(['--out', output]);
    assert.equal(code, 0);
    assert.match(await fs.readFile(path.join(output, 'index.html'), 'utf8'), /<!doctype html>/);
    await assert.rejects(fs.access(path.join(output, 'stale.txt')));
  });

  it('prints usage for --help and rejects unknown options', async () => {
    assert.deepEqual(await run(['--help']), { code: 0, out: USAGE, err: '' });
    const unknown = await run(['--nope']);
    assert.equal(unknown.code, 2);
    assert.match(unknown.err, /Unknown option '--nope'/);
  });
});
