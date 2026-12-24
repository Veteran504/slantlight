/** Checks every ready-made puzzle. */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import PUZZLES from '../docs/js/puzzles.js';
import { decode, encode } from '../docs/js/codec.js';
import { candidates, judge, LEVELS, measure, practice, likeness, MAX_SOLUTIONS, WEEK } from '../docs/js/generator.js';
import { dayOf, numberOf, today, weekday } from '../docs/js/dates.js';
import { board, trace } from '../docs/js/rules.js';
import { solve } from '../docs/js/solver.js';

if (!isMainThread) {
  for (const n of workerData) { const p = decode(PUZZLES[n - 1]), m = judge(p, WEEK[weekday(dayOf(n))]); parentPort.postMessage([n, m && { ...m, answer: undefined, same: JSON.stringify(m.answer) === JSON.stringify(p.solutions) }]); }
} else {
  const last = PUZZLES.length, measures = new Map();
  test(`days 1 to ${last}: the solver proves each one, its fewest moves and its solutions`, async () => {
    const n = Math.max(2, Math.min(6, os.availableParallelism() - 1));
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: Array.from({ length: last }, (_, k) => k + 1).filter((k) => k % n === i) }); w.on('message', ([d, m]) => measures.set(d, m)); w.on('error', no); w.on('exit', ok); })));
    assert.equal(measures.size, last);
    for (const [d, m] of measures) { assert.ok(m, dayOf(d)); assert.ok(m.same, dayOf(d)); assert.ok(m.solutions <= MAX_SOLUTIONS && m.moves >= 3); assert.equal(decode(PUZZLES[d - 1]).moves, m.moves); }
  });
  test('difficulty rises through the week', () => {
    const avg = WEEK.map((_, w) => { const v = [...measures].filter(([d]) => weekday(dayOf(d)) === w).map(([, m]) => m.difficulty); return v.reduce((a, b) => a + b, 0) / v.length; });
    for (let i = 1; i < 7; i++) assert.ok(avg[i] > avg[i - 1] + 2, avg.map((x) => x.toFixed(1)).join(' '));
  });
  test('the file reaches at least 730 days past today', () => assert.ok(PUZZLES.length >= numberOf(today()) + 730));
  test('no puzzle is nearly the same as one of the 45 before it', () => { const all = PUZZLES.map(decode); for (let i = 1; i < all.length; i++) for (let j = Math.max(0, i - 45); j < i; j++) assert.ok(likeness(all[i], all[j]) < 0.5, dayOf(i + 1)); });
  test('every puzzle is well formed and none starts with an open flower', () => { for (const t of PUZZLES) { const p = decode(t); assert.equal(encode(p), t); assert.equal(trace(p, board(p)).lit.size, 0); const cells = [...p.walls, ...p.flowers.map((f) => f.cell), ...p.bolted.map((b) => b.cell)]; assert.equal(new Set(cells).size, cells.length); assert.ok(p.windows.every((w) => !p.walls.includes(w.cell))); } });
  test('practice: every level gives sound puzzles, harder from level to level, the same for the same address', () => {
    let last = 0;
    for (const { id, range } of LEVELS) {
      let sum = 0; const seen = new Set();
      for (let i = 0; i < 12; i++) {
        const p = practice(id, `t${i}`), r = solve(p, 9), m = measure(p, r); seen.add(encode(p));
        assert.equal(r.moves, p.moves); assert.deepEqual(r.solutions, p.solutions); assert.deepEqual(decode(encode(p)), JSON.parse(JSON.stringify(p))); assert.equal(trace(p, board(p)).lit.size, 0); assert.ok(m.difficulty >= range[0] && m.difficulty <= range[1]); sum += m.difficulty;
      }
      assert.equal(seen.size, 12); assert.equal(encode(practice(id, 't3')), encode(practice(id, 't3'))); assert.ok(sum / 12 > last + 4, id); last = sum / 12;
    }
  });
  test('no louvre in a daily puzzle', () => assert.ok(PUZZLES.every((t) => decode(t).bolted.every((b) => b.type !== 'louvre'))));
  test('published puzzles are what the generator makes from the date', () => { for (const d of ['2026-12-01', '2026-12-05', '2026-12-24', '2027-06-16', '2028-02-29']) assert.ok(candidates(d, { keep: 4 }).some((c) => encode(c.p) === PUZZLES[numberOf(d) - 1]), d); });
}
