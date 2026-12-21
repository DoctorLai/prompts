import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { createStaticServer, main } from '../../scripts/serve.mjs';

describe('static server', () => {
  let dir;
  let server;
  let base;

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-serve-'));
    await fs.mkdir(path.join(dir, 'media', 'girl'), { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), '<h1>home</h1>');
    await fs.writeFile(path.join(dir, 'app.js'), 'export {};');
    await fs.writeFile(path.join(dir, 'media', 'girl', '深夜 1.jpg'), 'jpg');
    await fs.mkdir(path.join(dir, 'p', '深夜'), { recursive: true });
    await fs.writeFile(path.join(dir, 'p', '深夜', 'index.html'), '<h1>page</h1>');
    await fs.writeFile(path.join(os.tmpdir(), `${path.basename(dir)}-secret.txt`), 'secret');
    server = createStaticServer(dir);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.join(os.tmpdir(), `${path.basename(dir)}-secret.txt`), { force: true });
  });

  it('serves files with the right content type, and index.html for directories', async () => {
    const home = await fetch(`${base}/`);
    assert.equal(home.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await home.text(), '<h1>home</h1>');
    const script = await fetch(`${base}/app.js?v=123`);
    assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8');
    const image = await fetch(`${base}/media/girl/${encodeURIComponent('深夜 1.jpg')}`);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
  });

  it('adds the final "/" to directory addresses, like GitHub Pages', async () => {
    const page = `${base}/p/${encodeURIComponent('深夜')}`;
    const redirect = await fetch(`${page}?a=1`, { redirect: 'manual' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), `${encodeURIComponent('深夜')}/?a=1`);
    const followed = await fetch(page);
    assert.equal(followed.url, `${page}/`);
    assert.equal(await followed.text(), '<h1>page</h1>');
  });

  it('answers 404 for missing files, with the 404.html of the site when it has one', async () => {
    const plain = await fetch(`${base}/missing.js`);
    assert.deepEqual([plain.status, await plain.text()], [404, 'Not found']);
    await fs.writeFile(path.join(dir, '404.html'), '<h1>lost</h1>');
    try {
      const page = await fetch(`${base}/p/${encodeURIComponent('深夜')}/old/`);
      assert.equal(page.status, 404);
      assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
      assert.equal(await page.text(), '<h1>lost</h1>');
    } finally {
      await fs.rm(path.join(dir, '404.html'));
    }
  });

  it('rejects other methods', async () => {
    assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
  });

  it('never serves files outside the root', async () => {
    const name = `${path.basename(dir)}-secret.txt`;
    for (const attempt of [`/..%2f${name}`, `/%2e%2e/${name}`, `/..%5c${name}`]) {
      const response = await fetch(base + attempt);
      assert.ok([403, 404].includes(response.status), `${attempt} -> ${response.status}`);
      assert.notEqual(await response.text(), 'secret');
    }
  });
});

describe('serve CLI', () => {
  let dir;
  const servers = [];
  const run = async (argv, env = {}) => {
    const out = [];
    const err = [];
    const server = await main(argv, {
      env,
      log: (line) => out.push(line),
      error: (line) => err.push(line),
    });
    if (server) servers.push(server);
    return { server, out: out.join('\n'), err: err.join('\n') };
  };

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prompts-serve-cli-'));
    await fs.writeFile(path.join(dir, 'index.html'), 'ok');
  });

  afterAll(async () => {
    await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('serves the folder and prints the actual address', async () => {
    const { server, out } = await run(['--dir', dir], { PORT: '0' });
    const { port } = server.address();
    assert.ok(port > 0);
    assert.match(out, new RegExp(`at http://127\\.0\\.0\\.1:${port}/$`));
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'ok');
  });

  it('explains what to do when it cannot start', async () => {
    const missing = await run(['--dir', path.join(dir, 'missing'), '--port', '0']);
    assert.equal(missing.server, null);
    assert.match(missing.err, /No site found in .*missing\. Run "npm run build" first\./);

    const invalid = await run(['--dir', dir, '--port', 'http']);
    assert.equal(invalid.server, null);
    assert.equal(invalid.err, 'Invalid port "http".');

    const { server } = await run(['--dir', dir, '--port', '0']);
    const busy = await run(['--dir', dir, '--port', String(server.address().port)]);
    assert.equal(busy.server, null);
    assert.match(busy.err, /^Port \d+ is already in use/);
  });
});
