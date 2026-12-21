#!/usr/bin/env node
/**
 * Tiny static file server for previewing the built site (no dependencies).
 * Usage: node scripts/serve.mjs [--dir dist] [--port 8080] [--host 127.0.0.1]
 */
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};

/**
 * Create an HTTP server that serves files from `dir`. Like GitHub Pages, directories resolve to
 * their index.html, a directory address without the final "/" redirects to the one with it, and
 * missing addresses get the site's 404.html when it has one.
 * @param {string} dir
 */
export function createStaticServer(dir) {
  const root = path.resolve(dir);
  return http.createServer(async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(body);
    };
    const notFound = async () => {
      const page = await fs.readFile(path.join(root, '404.html')).catch(() => null);
      if (!page) return send(404, 'Not found');
      response.writeHead(404, {
        'content-type': MIME_TYPES['.html'],
        'content-length': page.length,
        'cache-control': 'no-cache',
      });
      response.end(request.method === 'HEAD' ? undefined : page);
    };
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return send(405, 'Method not allowed');
    let file;
    let url;
    try {
      url = new URL(request.url, 'http://localhost');
      file = path.join(root, decodeURIComponent(url.pathname));
    } catch {
      return send(400, 'Bad request');
    }
    if (file !== root && !file.startsWith(root + path.sep)) return send(403, 'Forbidden');

    let stat = await fs.stat(file).catch(() => null);
    if (stat?.isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        // Relative ("name/"), so the redirect cannot leave this server.
        response.writeHead(301, { location: `${path.posix.basename(url.pathname)}/${url.search}` });
        return response.end();
      }
      file = path.join(file, 'index.html');
      stat = await fs.stat(file).catch(() => null);
    }
    if (!stat?.isFile()) return notFound();

    response.writeHead(200, {
      'content-type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': 'no-cache',
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).pipe(response);
  });
}

/**
 * Start serving `dir` and resolve once the server is listening.
 * @param {{dir: string, port?: number, host?: string, log?: (line: string) => void}} options
 * @returns {Promise<http.Server>}
 */
export function startServer({ dir, port = 8080, host = '127.0.0.1', log = console.log }) {
  const server = createStaticServer(dir);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const shownHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
      const shownDir = path.relative(process.cwd(), dir) || '.';
      log(`Serving ${shownDir}/ at http://${shownHost}:${server.address().port}/`);
      resolve(server);
    });
  });
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Run the preview server command.
 * @param {string[]} argv arguments after the script name
 * @param {object} [io]
 * @param {string} [io.root] repository root (the default --dir is <root>/dist)
 * @param {Record<string, string | undefined>} [io.env] PORT and HOST provide the defaults
 * @param {(line: string) => void} [io.log]
 * @param {(line: string) => void} [io.error]
 * @returns {Promise<http.Server | null>} the running server, or null when it could not start
 */
export async function main(
  argv,
  { root = ROOT, env = process.env, log = console.log, error = console.error } = {},
) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        dir: { type: 'string', default: path.join(root, 'dist') },
        port: { type: 'string', default: env.PORT ?? '8080' },
        host: { type: 'string', default: env.HOST ?? '127.0.0.1' },
      },
    }));
  } catch (parseError) {
    error(
      `${parseError.message}\n\nUsage: node scripts/serve.mjs [--dir dist] [--port 8080] [--host 127.0.0.1]`,
    );
    return null;
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    error(`Invalid port "${values.port}".`);
    return null;
  }
  const dir = path.resolve(values.dir);
  if (!(await fs.stat(path.join(dir, 'index.html')).catch(() => null))) {
    error(`No site found in ${dir}. Run "npm run build" first.`);
    return null;
  }
  try {
    return await startServer({ dir, port, host: values.host, log });
  } catch (listenError) {
    if (listenError.code !== 'EADDRINUSE') throw listenError;
    error(`Port ${port} is already in use. Choose another one, e.g. PORT=8081 npm run serve.`);
    return null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!(await main(process.argv.slice(2)))) process.exitCode = 1;
}
