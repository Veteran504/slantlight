import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Game } from '../docs/js/game.js';
import { addDays, dayOf, isDay, msToMidnight, numberOf, today, weekday } from '../docs/js/dates.js';
import { clean, clock, layout, pack, Record, shareText, streaks, summary, unpack } from '../docs/js/record.js';
import { puzzleOf } from '../docs/js/daily.js';
import { LESSONS, lessonsFor } from '../docs/js/lessons.js';
import { fromHash, newSeed, toHash } from '../docs/js/practice.js';
import { practice } from '../docs/js/generator.js';

const day = '2026-12-06', p = await puzzleOf(day), s0 = p.solutions[0];
const solveIt = (g) => { for (const c of s0.turned) g.turn(c); for (const [c, x] of s0.placed) g.put(c, x.type, x.slant); };
const free = (g, n) => [...Array(p.w * p.h).keys()].filter((c) => !p.walls.includes(c) && !p.flowers.some((f) => f.cell === c) && !p.bolted.some((b) => b.cell === c) && !s0.placed.some(([x]) => x === c))[n];

test('playing the shortest solution uses the fewest moves', () => { const g = new Game(p); solveIt(g); assert.ok(g.done); assert.equal(g.moves, p.moves); assert.equal(g.put(free(g, 0), 'mirror'), false); });
test('counting moves: aiming is free, everything else costs', () => {
  const g = new Game(p), a = free(g, 0), b = free(g, 1);
  g.put(a, 'mirror'); g.turn(a); g.turn(a); assert.equal(g.moves, 1);
  g.put(b, 'mirror'); g.turn(a); assert.equal(g.moves, 3);
  g.carry(a, free(g, 2)); assert.equal(g.moves, 3, 'it was just touched'); g.carry(b, free(g, 3)); assert.equal(g.moves, 4);
  g.lift(free(g, 3)); assert.equal(g.moves, 4); assert.equal(g.left.mirror, p.tray.mirror - 1);
});
test('the tray and the board set limits', () => {
  const g = new Game(p); let n = 0; for (let i = 0; i < 20; i++) if (g.put(free(g, i), 'mirror')) n++;
  assert.equal(n, p.tray.mirror); assert.equal(g.put(p.walls[0], 'half'), false); assert.equal(g.put(p.flowers[0].cell, 'half'), false); assert.equal(g.lift(p.bolted[0].cell), false); assert.equal(g.turn(p.walls[0]), false);
});
test('undo and clear bring back the board, not the moves', () => {
  const g = new Game(p), a = free(g, 0); g.put(a, 'mirror'); g.turn(p.bolted[0].cell); g.undo();
  assert.equal(g.turned.size, 0); assert.ok(g.placed.has(a)); assert.equal(g.moves, 2); g.reset(); assert.equal(g.placed.size, 0); g.undo(); assert.ok(g.placed.has(a)); g.undo(); assert.equal(g.undo(), false);
});
test('hints lead to a solution, one square at a time, and never say which way', () => {
  const g = new Game(p); g.put(free(g, 0), 'mirror'); g.put(free(g, 1), 'mirror');
  for (let i = 0; i < 40 && !g.done; i++) {
    const h = g.hint(), x = new Map(s0.placed); assert.ok(h.text);
    const s = p.solutions.find((q) => q.placed.some(([c]) => c === h.cell)), want = s && new Map(s.placed).get(h.cell);
    if (/square empty|other kind/.test(h.text)) g.lift(h.cell); else if (/belongs/.test(h.text)) g.put(h.cell, g.left[want.type] ? want.type : 'mirror', 1 - want.slant); else g.turn(h.cell);
    void x;
  }
  assert.ok(g.done); assert.ok(g.hints > 3);
});
test('a saved game comes back; a damaged one is ignored', () => {
  const g = new Game(p); g.put(free(g, 0), 'mirror', 1); g.turn(p.bolted[0].cell); g.ms = 1234.5; const s = JSON.parse(JSON.stringify(g.save())), back = new Game(p, s);
  assert.deepEqual([...back.pieces], [...g.pieces]); assert.equal(back.moves, 2); assert.equal(back.ms, 1235);
  for (const bad of [{}, { ...s, placed: [[p.walls[0], 'mirror', 0]] }, { ...s, placed: [[free(g, 0), 'laser', 0]] }, { ...s, placed: Array(9).fill([free(g, 0), 'mirror', 0]) }, { ...s, moves: -1 }, { ...s, turned: [0.5] }, { ...s, placed: 'x' }, { ...s, placed: [[9999, 'mirror', 0]] }]) { const e = new Game(p, bad); assert.equal(e.placed.size + e.turned.size + e.moves, 0, JSON.stringify(bad)); }
  assert.equal(new Game(p, { ...s, done: true }).done, false, 'done is worked out, not believed');
});

test('days: numbers, weekdays, leap days and year ends', () => {
  assert.equal(numberOf('2026-12-01'), 1); assert.equal(numberOf('2026-12-24'), 24); assert.equal(dayOf(32), '2027-01-01'); assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(weekday('2026-12-24'), 3); assert.equal(weekday('2026-12-27'), 6);
  for (const x of ['2026-2-1', '2026-02-30', '', null, '2026-13-01']) assert.equal(isDay(x), false); assert.ok(isDay('2028-02-29'));
});
test('the day changes at local midnight', () => {
  assert.equal(today(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31'); assert.equal(today(new Date(2027, 0, 1, 0, 0, 0)), '2027-01-01'); assert.equal(msToMidnight(new Date(2026, 11, 31, 23, 59, 59)), 1000);
});
test('the same date gives the same puzzle in every time zone, also on days when clocks change', () => {
  const code = `import {today,numberOf,weekday} from './docs/js/dates.js'; import {candidates} from './docs/js/generator.js'; import {encode} from './docs/js/codec.js';
    const o=[]; for (const [y,m,d] of [[2026,11,24],[2027,2,14],[2027,2,28],[2027,9,31],[2027,10,7]]) for (const h of [0,3,12,23]) { const t=today(new Date(y,m,d,h,30)); o.push(t,numberOf(t),weekday(t)); } console.log(JSON.stringify([o, encode(candidates('2026-12-24')[0].p)]))`;
  const out = ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kathmandu', 'America/New_York', 'Europe/London'].map((TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' }));
  assert.equal(new Set(out).size, 1);
});

const R = (onTime = true, o) => ({ moves: 5, ms: 60000, hints: 0, fewest: 5, onTime, ...o });
test('streaks: missed days, late solves and a day still open', () => {
  const r = { '2026-12-20': R(), '2026-12-21': R(), '2026-12-22': R(false), '2026-12-23': R(), '2026-12-24': R() };
  assert.deepEqual(streaks(r, '2026-12-24'), { now: 2, best: 2 }); assert.deepEqual(streaks(r, '2026-12-25'), { now: 2, best: 2 }); assert.deepEqual(streaks(r, '2026-12-26'), { now: 0, best: 2 }); assert.deepEqual(streaks({}, '2026-12-26'), { now: 0, best: 0 });
  assert.deepEqual(streaks({ '2026-12-31': R(), '2027-01-01': R(), '2027-01-02': R() }, '2027-01-02'), { now: 3, best: 3 });
});
test('stats', () => assert.deepEqual(summary({ '2026-12-23': R(true, { ms: 1000 }), '2026-12-24': R(true, { moves: 9, hints: 2, ms: 3000 }) }, '2026-12-24'), { solved: 2, fewest: 1, unaided: 1, median: 1000, now: 2, best: 2 }));
const memory = (v) => ({ v, getItem() { return this.v ?? null; }, setItem(k, x) { this.v = x; } });
test('damaged saved data: the sound part is kept', () => {
  for (const raw of ['', 'null', '[]', '"x"', '{', '{"results":5,"games":null}', '\0']) assert.deepEqual(clean(raw), { results: {}, games: {}, seen: [], practice: { solved: {}, done: [], now: null } }, raw);
  const c = clean(JSON.stringify({ results: { '2026-12-24': R(), '2026-12-23': { moves: 'x' }, nonsense: R() }, games: { '2026-12-22': 7, '2026-12-21': {} }, seen: [1, 'moon'] }));
  assert.deepEqual(Object.keys(c.results), ['2026-12-24']); assert.deepEqual(Object.keys(c.games), ['2026-12-21']); assert.deepEqual(c.seen, ['moon']);
});
test('storage: blocked, shared between tabs, first result counts', () => {
  const blocked = new Record({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); blocked.finish(day, R()); assert.equal(blocked.kept, false); assert.ok(blocked.data.results[day]);
  const m = memory(), a = new Record(m), b = new Record(m); a.finish('2026-12-05', R()); b.finish('2026-12-06', R()); b.finish('2026-12-06', R(true, { moves: 99 })); a.see('moon');
  assert.deepEqual(Object.keys(new Record(m).data.results).sort(), ['2026-12-05', '2026-12-06']); assert.equal(new Record(m).data.results['2026-12-06'].moves, 5); assert.ok(new Record(m).saw('moon'));
});
test('the shared result tells how it went and nothing about the solution', () => {
  assert.equal(shareText(day, p, R(true, { fewest: p.moves, moves: p.moves, ms: 125000 }), 3, 'https://x.test/'), `Slantlight 6, Sunday\n${'🌻'.repeat(p.flowers.filter((f) => !f.light).length)}${'💠'.repeat(p.flowers.filter((f) => f.light).length)}\n⭐ ${p.moves} moves, the fewest possible\n⏱️ 2:05 · 🔥 3 days\nhttps://x.test/`);
  assert.match(shareText(day, p, R(false, { moves: 11, hints: 1 }), 3, ''), /11 moves \(fewest 5\)\n⏱️ 1:00 · 💡 1 hint$/); assert.equal(clock(3725000), '1:02:05');
});
test('new pieces come with a lesson, once', async () => {
  const wed = await puzzleOf('2026-12-02'), seen = new Set(['mirror', 'bolted']), ids = (q) => lessonsFor(q, (id) => seen.has(id)).map((l) => l.id);
  assert.deepEqual(ids(wed), ['half']); assert.deepEqual(ids(p), ['half', 'moon']); seen.add('half'); assert.deepEqual(ids(wed), []); assert.equal(LESSONS.length, 5);
});
test('two tabs: a stale one never undoes what the other saved', () => {
  const m = memory(), a = new Record(m); a.keep('2026-12-20', { moves: 1, done: false }); const b = new Record(m);
  b.finish('2026-12-20', R()); b.keep('2026-12-20', { moves: 5, done: true }); a.keep('2026-12-20', { moves: 1, done: false }); a.keep('2026-12-21', { moves: 2, done: false });
  const c = new Record(m); assert.equal(c.game('2026-12-20').done, true); assert.equal(c.game('2026-12-21').moves, 2);
});
test('progress is kept for any number of days', () => {
  const m = memory(), a = new Record(m); for (let i = 1; i <= 90; i++) a.keep(dayOf(i + 30), { moves: i, done: false }); a.keep('2026-12-02', { moves: 1, done: false });
  assert.equal(new Record(m).game('2026-12-02').moves, 1); assert.equal(Object.keys(new Record(m).data.games).length, 91);
});
test('hints: asking twice counts once, and the first ones point at squares in the light', async () => {
  const g = new Game(p); g.hint(); g.hint(); assert.equal(g.hints, 1); g.put(free(g, 0), 'mirror'); g.hint(); assert.equal(g.hints, 2);
  for (const d of ['2026-12-01', '2026-12-04', '2026-12-13']) { const n = new Game(await puzzleOf(d)), h = n.hint(); if (/belongs/.test(h.text)) assert.ok(n.light.steps.some((s) => s.cell === h.cell) || n.p.solutions[0].placed.every(([c]) => !n.light.steps.some((s) => s.cell === c)), d); }
});
test('practice is kept apart: counted once, an open puzzle is never pushed out by a solved one, damaged parts dropped', () => {
  const m = memory(), a = new Record(m), g = { placed: [], turned: [], moves: 1, hints: 0, ms: 5, done: false }, A = { level: 'easy', seed: 'aaa', code: 'x' }, B = { level: 'easy', seed: 'bbb', code: 'y' };
  a.finish('2026-12-24', R()); a.practise(A, g); a.solvedPractice(A); a.solvedPractice(A); a.practise(A, { ...g, done: true });
  const b = new Record(m); b.practise(B, g); a.practise(A, { ...g, done: true }); a.practise(A, { ...g, done: true });
  const c = new Record(m); assert.equal(c.data.practice.solved.easy, 1); assert.equal(c.data.practice.now.seed, 'bbb'); assert.deepEqual(Object.keys(c.data.results), ['2026-12-24']);
  b.practise(B, { ...g, done: true }); b.practise(A, g); assert.equal(new Record(m).data.practice.now.seed, 'aaa');
  const d = clean(JSON.stringify({ practice: { solved: { easy: -1, hard: 3, other: 9 }, now: { level: 'x', seed: '../', code: 1 } } })); assert.deepEqual(d.practice, { solved: { hard: 3 }, done: [], now: null });
});
test('a first hint always points into the light, also when a louvre is shut', () => {
  for (const level of ['easy', 'medium', 'hard']) for (let i = 0; i < 25; i++) { const n = new Game(practice(level, `h${i}`)), h = n.hint(), lit = new Set(n.light.steps.map((x) => x.cell)); assert.ok(lit.has(h.cell), `${level} h${i}: ${h.text}`); }
});
test('practice addresses', () => {
  assert.deepEqual(fromHash('practice-hard-k3f9x'), { level: 'hard', seed: 'k3f9x' }); assert.equal(toHash({ level: 'easy', seed: '0a' }), 'practice-easy-0a');
  for (const x of ['', 'practice-hard-', 'practice-huge-abc', 'practice-hard-ABC', 'practice-hard-a/b', '2026-12-24', 'practice-easy-aaaaaaaaaaaaa']) assert.equal(fromHash(x), null, x);
  for (let i = 0; i < 50; i++) assert.ok(fromHash(toHash({ level: 'expert', seed: newSeed() })));
});
test('hints follow the light: the first wrong thing it meets comes first', async () => {
  const q = await puzzleOf('2026-12-09'), g0 = new Game(q), lit = new Set(g0.light.steps.map((x) => x.cell));
  const sol = q.solutions.find((s) => s.placed.some(([c]) => lit.has(c))), [c, x] = sol.placed.find(([k]) => lit.has(k));
  const lean = new Game(q); lean.put(c, x.type, 1 - x.slant); const h = lean.hint(); assert.equal(h.cell, c); assert.match(h.text, /lean the other way/);
  const fri = await puzzleOf('2026-12-25'), f = new Game(fri), first = new Set(f.light.steps.map((y) => y.cell)), s = fri.solutions[0], half = s.placed.find(([, y]) => y.type === 'half');
  if (first.has(half[0])) { f.put(half[0], 'mirror', half[1].slant); assert.match(f.hint().text, /other kind/); }
  for (const p of [q, fri]) for (let seed = 1; seed < 40; seed++) { // any mess, then nothing but hints
    let r = seed * 7919; const rnd = (n) => (r = (r * 48271) % 2147483647) % n, g = new Game(p); for (let i = 0; i < 6; i++) { g.put(rnd(49), rnd(4) ? 'mirror' : 'half', rnd(2)); if (p.bolted.length) g.turn(p.bolted[rnd(p.bolted.length)].cell); }
    for (let i = 0; i < 40 && !g.done; i++) { const { cell, text } = g.hint(), want = p.solutions.map((z) => new Map(z.placed).get(cell)).find(Boolean); if (/square empty|other kind/.test(text)) g.lift(cell); else if (/belongs/.test(text)) g.put(cell, g.left[want.type] ? want.type : want.type === 'half' ? 'mirror' : 'half', want.slant); else g.turn(cell); }
    assert.ok(g.done, `seed ${seed}`);
  }
});
test('taking a piece back is free, also when it had to be tapped first', () => {
  const g = new Game(p), a = free(g, 0), b = free(g, 1); g.put(a, 'mirror'); g.put(b, 'mirror'); g.turn(a); assert.equal(g.moves, 3); g.lift(a); assert.equal(g.moves, 2);
  g.put(a, 'mirror'); g.turn(b); g.turn(a); g.turn(b); g.lift(a); assert.equal(g.moves, 6, 'only the last tap is given back'); g.lift(b); assert.equal(g.moves, 6);
});
test('take back and undo never hide a wasted move', () => {
  const g = new Game(p), a = free(g, 0), b = free(g, 1); g.put(a, 'mirror'); g.put(b, 'mirror'); g.turn(a); g.lift(a); assert.equal(g.moves, 2); g.undo(); assert.equal(g.moves, 3); assert.equal(g.placed.get(a).slant, 1);
  g.undo(); assert.equal(g.moves, 3); assert.equal(g.placed.get(a).slant, 0); g.lift(a); g.undo(); assert.equal(g.moves, 3, 'a plain take back costs nothing either way');
});
test('a hint never calls a right piece wrong: every part of every solution of every stored puzzle', async () => {
  const { default: all } = await import('../docs/js/puzzles.js'), { decode } = await import('../docs/js/codec.js');
  for (const [n, t] of all.entries()) { const q = decode(t); for (const s of q.solutions) { const parts = [...s.turned.map((c) => [c]), ...s.placed]; for (let m = 1; m < 2 ** parts.length - 1; m++) {
    const g = new Game(q); parts.forEach(([c, x], i) => { if (m & (1 << i)) { if (x) g.placed.set(c, x); else g.turned.add(c); } }); if (g.light.solved) continue;
    const h = g.hint(); assert.ok(!parts.some(([c], i) => c === h.cell && m & (1 << i)), `${dayOf(n + 1)}: "${h.text}" at ${h.cell}`);
  } } }
});

test('moving a piece costs the same by keyboard (take back, put down) as by dragging', () => {
  const a = free(new Game(p), 0), b = free(new Game(p), 1), c = free(new Game(p), 2), both = (...steps) => steps.map((f) => { const g = new Game(p); f(g); return g.moves; });
  assert.deepEqual(both((g) => { g.put(a, 'mirror'); g.carry(a, b); g.carry(b, c); }, (g) => { g.put(a, 'mirror'); g.lift(a); g.put(b, 'mirror'); g.lift(b); g.put(c, 'mirror'); }), [1, 1]);
  assert.deepEqual(both((g) => { g.put(a, 'mirror'); g.put(b, 'mirror'); g.carry(a, c); }, (g) => { g.put(a, 'mirror'); g.put(b, 'mirror'); g.lift(a); g.put(c, 'mirror'); }), [3, 3]);
  assert.deepEqual(both((g) => { g.put(a, 'mirror'); g.put(b, 'mirror'); g.turn(a); g.carry(a, c); }, (g) => { g.put(a, 'mirror'); g.put(b, 'mirror'); g.turn(a); g.lift(a); g.put(c, 'mirror'); }), [3, 3]);
  const g = new Game(p); g.put(a, 'mirror'); g.lift(a); g.undo(); assert.ok(g.placed.has(a)); g.turn(a); assert.equal(g.moves, 1); g.lift(a); g.turn(p.bolted[0].cell); g.put(b, 'mirror'); assert.equal(g.moves, 3, 'something else came between');
});
test('a reload in the middle of a move, or after a hint, costs nothing', () => {
  const again = (g) => new Game(p, JSON.parse(JSON.stringify(g.save()))), a = free(new Game(p), 0);
  let g = new Game(p); g.put(a, 'mirror'); g = again(g); g.turn(a); assert.equal(g.moves, 1); g.lift(a); g = again(g); g.put(free(g, 1), 'mirror'); assert.equal(g.moves, 1);
  const h = g.hint(); g = again(g); assert.deepEqual(g.hint(), h); assert.equal(g.hints, 1);
  g = new Game(p); g.put(a, 'mirror'); g.put(free(g, 1), 'mirror'); g.turn(a); g = again(g); g.lift(a); assert.equal(g.moves, 2, 'the turn is given back');
  for (const odd of [{ fresh: 'x' }, { fresh: p.walls[0], paid: 3 }, { hand: 'constructor' }, { hand: {} }, { hinted: 'yes' }]) { const o = new Game(p, { ...g.save(), fresh: null, paid: null, hand: null, hinted: false, ...odd }); assert.deepEqual([o.fresh, o.paid, o.hand, o.hinted], [null, null, null, undefined], JSON.stringify(odd)); }
});
test('a tab that was only looked at never writes over another one', () => {
  const m = memory(), g = (moves, ms) => ({ placed: Array(moves).fill([1, 'mirror', 0]), turned: [], moves, hints: 0, ms, done: false }), a = new Record(m), b = new Record(m), A = { level: 'easy', seed: 'aaa', code: 'x' };
  b.keep(day, g(1, 10)); a.keep(day, g(4, 90)); b.keep(day, g(1, 5000), true); assert.deepEqual(new Record(m).game(day), g(4, 90));
  a.keep(day, g(4, 200), true); assert.equal(new Record(m).game(day).ms, 200, 'time alone is kept'); b.read(); assert.equal(b.game(day).moves, 4);
  a.practise(A, g(3, 10)); b.practise(A, g(1, 99), true); assert.equal(new Record(m).data.practice.now.game.moves, 3); b.practise(A, g(3, 99), true); assert.equal(new Record(m).data.practice.now.game.ms, 99);
  const full = { v: m.v, getItem() { return this.v; }, setItem() { throw new Error('full'); } }, f = new Record(full); f.keep(day, g(5, 300)); f.read(); assert.equal(f.game(day).moves, 5, 'what could not be stored is still newer');
  f.practise(A, g(9, 1)); f.read(); assert.equal(f.data.practice.now.game.moves, 9); new Record(m).keep(day, { ...g(4, 1), done: true }); full.v = m.v; f.read(); assert.equal(f.game(day).done, true, 'solved in another tab wins');
  assert.equal(layout(g(1, 1)), layout(g(1, 2))); assert.notEqual(layout(g(1, 1)), layout(g(2, 1)));
});
test('progress travels in a link: exact, short, checked, and never worse than what is there', () => {
  const m = memory(), a = new Record(m); for (let i = 1; i <= 365; i++) if (i % 9) a.finish(dayOf(i), R(i % 5 > 0, { moves: 4 + (i % 13), ms: i * 7000, hints: i % 4, fewest: 4 }));
  for (let i = 0; i < 200; i++) a.solvedPractice({ level: 'hard', seed: `s${i}` }); a.see('moon'); a.see('mirror');
  const far = dayOf(365), text = pack(a.data), back = unpack(text, far); assert.match(text, /^[\w-]+$/); assert.ok(text.length < 3000, `${text.length}`);
  assert.deepEqual(back.results, a.data.results); assert.deepEqual(back.solved, { easy: 0, medium: 0, hard: 200, expert: 0 }); assert.deepEqual(back.seen, ['mirror', 'moon']);
  const b = new Record(memory()); b.finish(dayOf(5), R(true, { moves: 77 })); b.finish(dayOf(6), R(false, { moves: 78 })); b.finish(dayOf(10), R(false)); b.solvedPractice({ level: 'easy', seed: 'q' }); b.add(back); b.add(back);
  assert.equal(b.data.results[dayOf(5)].moves, 77); assert.equal(b.data.results[dayOf(6)].onTime, true); assert.equal(b.data.results[dayOf(6)].moves, 78, 'the result that was here stays'); assert.equal(Object.keys(b.data.results).length, Object.keys(a.data.results).length); assert.deepEqual(b.data.practice.solved, { easy: 1, hard: 200 }); assert.ok(b.saw('moon'));
  for (const bad of ['', 'AQ', '!!', text.slice(0, -1), text.slice(0, 900), text.slice(4), `${text}AAAA`, text.replace(/.$/, (c) => (c === 'A' ? 'Q' : 'A')), 'A'.repeat(5000)]) assert.equal(unpack(bad, far), null, bad.slice(0, 20));
  assert.deepEqual(unpack(pack(new Record(memory()).data)).results, {});
  const link = (r, d = '2026-12-20') => pack({ results: { [d]: { moves: 5, ms: 1999, hints: 0, fewest: 5, onTime: true, ...r } }, practice: { solved: {} }, seen: [] });
  assert.equal(unpack(link(), '2026-12-20').results['2026-12-20'].ms, 1000, 'the clock never jumps up'); assert.ok(unpack(link(), '2026-12-19')); assert.deepEqual(unpack(link(), '2026-12-18').results, {}, 'a day that has not come is skipped'); assert.equal(unpack(link({ fewest: 0 }), far), null); assert.equal(unpack(link({ moves: 4 }), far), null);
  const many = {}; for (let i = 1; i < 30000; i++) many[dayOf(i)] = { moves: 5, ms: 1, hints: 0, fewest: 5, onTime: true }; assert.ok(pack({ results: many, practice: { solved: {} }, seen: [] }).length > 1e5);
  let s = 5; const rnd = (n) => (s = (s * 48271) % 2147483647) % n; for (let i = 0; i < 3000; i++) { const t = [...text.slice(0, 40 + rnd(80))]; t[rnd(t.length)] = 'AZaz09-_'[rnd(8)]; const u = unpack(t.join(''), far); if (u) for (const d of Object.keys(u.results)) assert.ok(isDay(d)); }
});
