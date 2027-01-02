// Minimal static server for the browser tests. Serves POOL_ROOT (default: the repo root).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };

// `cache` lets the browser keep files for ten minutes, as GitHub Pages does for the published site. For a check that
// starts many games in one page; leave it off where a test changes files while the page is open.
/** @param {string} [root] @param {{ cache?: boolean }} [options] @returns {Promise<{ url: string, close(): Promise<void> }>} */
export function serve(root = process.env.POOL_ROOT || fileURLToPath(new URL('../../', import.meta.url)), { cache = false } = {}) {
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    if (path.endsWith('/')) path += 'index.html';
    try { const body = await readFile(join(root, path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', ...(cache && { 'cache-control': 'max-age=600' }) }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise(d => server.close(() => d())) })));
}
