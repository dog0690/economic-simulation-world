// A tiny static server plus a browser helper for local checks. Used by the smoke test and the screenshot tools.
//   node dev/tools/serve.mjs [port]     then open the printed address

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/plain' };

export function serve(port = 0) {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPE[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(port, '127.0.0.1', () => done({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

// Opens a page in headless Chromium with software WebGL. LIB can point at a folder holding three.min.js and font files
// for machines with no way out to the CDNs.
export async function browser({ width = 1280, height = 800, scale = 1, touch = false, theme = 'light', lib = process.env.LIB } = {}) {
  const require = createRequire(import.meta.url);
  let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, colorScheme: theme });
  const page = await ctx.newPage(), log = [];
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/three.min.js|GPU stall|GL Driver/.test(m.text())) log.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', e => log.push(`crash: ${e.stack || e.message}`));
  if (lib) await page.route(/^https:/, route => {
    const u = route.request().url();
    if (u.includes('three')) return route.fulfill({ path: path.join(lib, 'three.min.js'), contentType: 'text/javascript' });
    if (u.includes('fonts.googleapis')) return route.fulfill({ path: path.join(lib, 'fonts.css'), contentType: 'text/css' });
    const f = path.join(lib, path.basename(new URL(u).pathname));
    return fs.existsSync(f) ? route.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
  });
  return { b, ctx, page, log };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const { url } = await serve(Number(process.argv[2]) || 8080); console.log(url); }
