/** Writes docs/js/puzzles.js: every day's puzzle, made ahead. Usage: node tools/make-puzzles.js [days]
 *  Days already in the file are never changed; only later days are added. */
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { candidates, likeness, VERSION } from '../docs/js/generator.js';
import { encode, decode } from '../docs/js/codec.js';
import { dayOf } from '../docs/js/dates.js';

if (!isMainThread) parentPort.on('message', (n) => parentPort.postMessage([n, candidates(dayOf(n), { keep: 4 }).map((c) => encode(c.p))]));
else {
  const file = fileURLToPath(new URL('../docs/js/puzzles.js', import.meta.url)), days = Number(process.argv[2] ?? 1500);
  const have = fs.existsSync(file) ? (await import('../docs/js/puzzles.js')).default : [];
  const made = new Map();
  let next = have.length + 1, busy = 0;
  await new Promise((done) => {
    const feed = (w) => { if (next <= days) { busy++; w.postMessage(next++); } else { w.terminate(); if (!busy) done(); } };
    for (let i = 0; i < Math.max(1, Math.min(6, os.availableParallelism() - 2)); i++) {
      const w = new Worker(new URL(import.meta.url));
      w.on('message', ([n, list]) => { busy--; made.set(n, list); if (made.size % 250 === 0) console.log(`${made.size} days`); feed(w); });
      w.on('error', (e) => { throw e; });
      feed(w);
    }
  });
  const out = [...have];
  for (let n = have.length + 1; n <= days; n++) {
    const recent = out.slice(-45).map(decode), pick = made.get(n).find((t) => recent.every((r) => likeness(decode(t), r) < 0.5));
    if (!pick) throw new Error(`no good puzzle for ${dayOf(n)}`);
    out.push(pick);
  }
  fs.writeFileSync(file, `// Made by tools/make-puzzles.js with generator version ${VERSION}. Line n+1 is day n, from 2026-12-01. Never edit or reorder.\nexport default [\n${out.map((t) => `'${t}',`).join('\n')}\n];\n`);
  console.log(`${out.length} days written, up to ${dayOf(out.length)}`);
}
