#!/usr/bin/env node
/**
 * Development mode: build, serve dist/ and rebuild whenever content/, site/, the
 * documentation or the site config changes (thumbnails are cached, so rebuilds are fast). Refresh the browser to see changes.
 * Usage: node scripts/dev.mjs [--port 8080] [--host 127.0.0.1]
 */
import { watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from './lib/build.mjs';
import { DOCS } from './lib/docs.mjs';
import { startServer } from './serve.mjs';

const DEBOUNCE_MS = 250;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist');
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: process.env.PORT ?? '8080' },
    host: { type: 'string', default: process.env.HOST ?? '127.0.0.1' },
  },
});

let running = false;
let pending = false;
let timer;

async function rebuild() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  const started = performance.now();
  try {
    const { diagnostics, stats } = await build({ root, outDir });
    diagnostics.report({ github: false });
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    if (diagnostics.errors.length > 0) {
      console.error(`✗ Build failed with ${diagnostics.errors.length} error(s).`);
    } else {
      console.log(`✓ Rebuilt ${stats.prompts} prompts in ${seconds}s`);
    }
  } catch (error) {
    console.error('✗ Build crashed:', error);
  } finally {
    running = false;
    if (pending) {
      pending = false;
      void rebuild();
    }
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(rebuild, DEBOUNCE_MS);
}

await rebuild();
await startServer({ dir: outDir, port: Number(values.port), host: values.host });
for (const dir of ['content', 'site']) {
  watch(path.join(root, dir), { recursive: true }, schedule);
}
for (const file of ['site.config.json', ...DOCS.map((doc) => doc.file)]) {
  watch(path.join(root, file), schedule);
}
console.log('Watching content/, site/, the documentation and site.config.json for changes…');
