import test from 'node:test';
import assert from 'node:assert/strict';
import { board, isOpen, trace } from '../docs/js/rules.js';
import { search, solve } from '../docs/js/solver.js';
import { LESSONS } from '../docs/js/lessons.js';

const P = (o) => ({ w: 5, h: 5, walls: [], windows: [{ cell: 10, dir: 0, light: 0 }], flowers: [], bolted: [], tray: { mirror: 0, half: 0 }, ...o });
const go = (p, ...pieces) => trace(p, new Map(pieces.map(([c, type, slant]) => [c, { type, slant }])));
const cells = (t) => t.steps.map((s) => s.cell);

test('light goes straight to the edge', () => assert.deepEqual(cells(go(P())), [10, 11, 12, 13, 14]));
test('stone stops light', () => assert.deepEqual(cells(go(P({ walls: [12] }))), [10, 11]));
test('a mirror turns light by a quarter, from all four sides and with both slants', () => {
  // going right, down, left, up through the middle square
  const from = [10, 2, 14, 22], out = { 0: [3, 2, 1, 0], 1: [1, 0, 3, 2] };
  for (const slant of [0, 1]) for (const dir of [0, 1, 2, 3]) {
    const s = go(P({ windows: [{ cell: from[dir], dir, light: 0 }] }), [12, 'mirror', slant]).steps.find((x) => x.cell === 12);
    assert.deepEqual(s.out, [out[slant][dir]]);
  }
});
test('a half-mirror turns light and lets it through', () => assert.deepEqual(cells(go(P(), [12, 'half', 0])).sort((a, b) => a - b), [2, 7, 10, 11, 12, 13, 14]));
test('light passes through flowers, and only its own light opens one', () => {
  const p = P({ flowers: [{ cell: 11, light: 0 }, { cell: 12, light: 1 }, { cell: 13, light: 0 }] }), t = go(p);
  assert.deepEqual([...t.lit], [0, 2]); assert.equal(t.solved, false);
  assert.ok(go(P({ flowers: [{ cell: 11, light: 0 }] })).solved);
});
test('both sides of a mirror work, and two lights cross without mixing', () => {
  const p = P({ windows: [{ cell: 10, dir: 0, light: 0 }, { cell: 14, dir: 2, light: 1 }] }), t = go(p, [12, 'mirror', 0]);
  assert.deepEqual(t.steps.filter((s) => s.light === 0).map((s) => s.cell), [10, 11, 12, 7, 2]);
  assert.deepEqual(t.steps.filter((s) => s.light === 1).map((s) => s.cell), [14, 13, 12, 17, 22]);
});
test('a louvre lets light pass only along its slats, from both sides', () => {
  const from = [10, 2, 14, 22];
  for (const slant of [0, 1]) for (const dir of [0, 1, 2, 3]) assert.deepEqual(go(P({ windows: [{ cell: from[dir], dir, light: 0 }] }), [12, 'louvre', slant]).steps.find((x) => x.cell === 12).out, dir % 2 === slant ? [dir] : []);
});
test('light in a loop ends', () => {
  const t = go(P(), [12, 'half', 0], [2, 'mirror', 0], [4, 'mirror', 1], [14, 'mirror', 0]);
  assert.ok(t.steps.length < 60);
});
test('bolted pieces can be turned but their squares are not open', () => {
  const p = P({ bolted: [{ cell: 12, type: 'mirror', slant: 0 }], walls: [3], flowers: [{ cell: 4, light: 0 }] });
  assert.equal(board(p).get(12).slant, 0); assert.equal(board(p, new Map(), new Set([12])).get(12).slant, 1);
  assert.deepEqual([12, 3, 4, 5].map((c) => isOpen(p, c)), [false, false, false, true]);
});
test('the solver agrees with trying everything on small boards', () => {
  let r = 7; const rnd = (n) => (r = (r * 48271) % 2147483647) % n;
  for (let k = 0; k < 60; k++) {
    const p = { w: 3, h: 3, walls: [rnd(9)], windows: [{ cell: 0, dir: rnd(2), light: 0 }], flowers: [], bolted: [], tray: { mirror: 2, half: 1 } };
    const free = [...Array(9).keys()].filter((c) => !p.walls.includes(c));
    p.flowers = [...new Set([free[rnd(8)], free[rnd(8)]])].map((cell) => ({ cell, light: 0 }));
    // every other board also has a louvre and a bolted mirror that can be turned
    if (k % 2) for (const type of ['louvre', 'mirror']) { const c = free.filter((x) => isOpen(p, x))[rnd(4)]; if (c !== undefined) p.bolted.push({ cell: c, type, slant: rnd(2) }); }
    const open = free.filter((c) => isOpen(p, c)), kinds = [['mirror', 0], ['mirror', 1], ['half', 0], ['half', 1]];
    let best = Infinity, ways = new Set();
    const turns = [...Array(2 ** p.bolted.length).keys()].map((b) => new Set(p.bolted.filter((_, i) => b & (1 << i)).map((x) => x.cell)));
    const rec = (i, m, left) => {
      for (const turned of turns) if (trace(p, board(p, m, turned)).solved) { const n = m.size + turned.size, key = [...m].map(([c, x]) => c + x.type + x.slant).join() + '+' + [...turned].sort((a, b) => a - b).join(); if (n < best) { best = n; ways = new Set(); } if (n === best) ways.add(key); }
      for (let j = i; j < open.length; j++) for (const [type, slant] of kinds) if (left[type]) { m.set(open[j], { type, slant }); rec(j + 1, m, { ...left, [type]: left[type] - 1 }); m.delete(open[j]); }
    };
    rec(0, new Map(), p.tray);
    if (best > 4) best = Infinity;
    const s = solve(p, 4);
    assert.equal(s ? s.moves : Infinity, best, JSON.stringify(p));
    if (s) assert.deepEqual(new Set(s.solutions.map((x) => x.placed.map(([c, y]) => c + y.type + y.slant).join() + '+' + x.turned.join())), ways);
  }
});
test('lessons can be solved in the moves they promise', () => {
  for (const l of LESSONS) {
    assert.equal(solve(l.p, 3).moves, l.p.moves, l.id);
    const s = l.p.solutions[0]; assert.ok(trace(l.p, board(l.p, new Map(s.placed), new Set(s.turned))).solved, l.id);
    assert.equal(trace(l.p, board(l.p)).solved, false);
  }
  assert.equal(search(LESSONS[0].p, 0).solutions.length, 0);
});
