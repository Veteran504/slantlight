/** Writes docs/sw.js with the list of files to keep for offline play and a version made from their contents. Run after every change in docs/. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const docs = fileURLToPath(new URL('../docs/', import.meta.url));
export function worker() {
  const files = fs.readdirSync(docs, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => fs.statSync(docs + f).isFile() && !['sw.js', 'share.png', '.nojekyll'].includes(f)).sort();
  const hash = crypto.createHash('sha256');
  // Line endings differ between systems; the version must not.
  for (const f of files) hash.update(f).update(/\.(png|woff2)$/.test(f) ? fs.readFileSync(docs + f) : fs.readFileSync(docs + f, 'utf8').replace(/\r\n/g, '\n'));
  return `// Written by tools/stamp.js. Keeps the whole game on the device, so it opens without a connection.
const VERSION = 'slantlight-${hash.digest('hex').slice(0, 12)}';
// Asked for by version, so that a server in the middle of an update can't hand out an old file as a new one.
const FILES = ${JSON.stringify(['./', ...files])};
addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f + '?' + VERSION, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('slantlight-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(docs + 'sw.js', worker()); console.log('docs/sw.js written'); }
