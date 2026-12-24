/** A small local server for docs/. Usage: node tools/serve.js [port] */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
export const serve = (port = 0) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const f = path.join(docs, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(docs) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(fs.readFileSync(f));
  }).listen(port, '127.0.0.1', () => ok(s));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(Number(process.argv[2] ?? 8080)); console.log(`http://localhost:${s.address().port}/`); }
