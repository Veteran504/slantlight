/** Makes the puzzle of a day from nothing but its date. VERSION is part of the seed: never change what a
 *  version does once its puzzles are public; add a new version instead. */
import { board, trace, ahead } from './rules.js';
import { solve } from './solver.js';
import { weekday } from './dates.js';

export const VERSION = 1;

/** Monday to Sunday. moves = pieces to put down plus bolted ones to turn. */
export const WEEK = [
  { size: 6, mirrors: 3, halves: 0, bolted: 0, flips: 0, boltedHalf: 0, moon: 0, flowers: 3, walls: [3, 6], goal: 27 },
  { size: 6, mirrors: 3, halves: 0, bolted: 2, flips: 1, boltedHalf: 0, moon: 0, flowers: 3, walls: [3, 6], goal: 33 },
  { size: 7, mirrors: 3, halves: 0, bolted: 2, flips: 1, boltedHalf: 1, moon: 0, flowers: 4, walls: [4, 8], goal: 38 },
  { size: 7, mirrors: 4, halves: 0, bolted: 2, flips: 1, boltedHalf: 1, moon: 0, flowers: 4, walls: [4, 8], goal: 44 },
  { size: 7, mirrors: 3, halves: 1, bolted: 1, flips: 1, boltedHalf: 0, moon: 0, flowers: 4, walls: [4, 8], goal: 49 },
  { size: 7, mirrors: 4, halves: 0, bolted: 2, flips: 1, boltedHalf: 0, moon: 1, flowers: 4, walls: [4, 8], goal: 53 },
  { size: 7, mirrors: 3, halves: 1, bolted: 2, flips: 1, boltedHalf: 1, moon: 1, flowers: 5, walls: [4, 7], goal: 60 },
];
export const MAX_SOLUTIONS = 3;

export function random(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One random try that is solvable by construction, or null. The solver decides whether it is any good. */
function sketch(spec, rnd) {
  const int = (n) => Math.floor(rnd() * n), n = spec.size, p = { w: n, h: n, walls: [], windows: [], flowers: [], bolted: [], tray: { mirror: spec.mirrors, half: spec.halves } };
  const cells = Array.from({ length: n * n }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) { const j = int(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  p.walls = cells.slice(0, spec.walls[0] + int(spec.walls[1] - spec.walls[0] + 1)).sort((a, b) => a - b);
  for (let light = 0; light <= spec.moon; light++) {
    const dir = int(4), k = int(n);
    const cell = [k * n, k, k * n + n - 1, (n - 1) * n + k][dir];
    if (p.walls.includes(cell) || p.windows.some((w) => w.cell === cell)) return null;
    p.windows.push({ cell, dir, light });
  }
  // Put pieces, one by one, on squares the light reaches; every earlier piece must still be reached.
  const parts = [];
  for (let i = 0; i < spec.mirrors; i++) parts.push({ type: 'mirror' });
  for (let i = 0; i < spec.halves; i++) parts.push({ type: 'half' });
  for (let i = 0; i < spec.bolted; i++) parts.push({ type: i < spec.boltedHalf ? 'half' : 'mirror', bolted: true, flip: i >= spec.bolted - spec.flips });
  for (let i = 0; i < (spec.louvres ?? 0); i++) parts.push({ type: 'louvre', bolted: true, flip: i < spec.louvreFlips });
  for (let i = parts.length - 1; i > 0; i--) { const j = int(i + 1); [parts[i], parts[j]] = [parts[j], parts[i]]; }
  const pieces = new Map();
  for (const part of parts) {
    let ok = false;
    for (let t = 0; t < 12 && !ok; t++) {
      const open = [...new Set(trace(p, pieces).steps.map((s) => s.cell))].filter((c) => !pieces.has(c));
      if (!open.length) return null;
      const cell = open[int(open.length)];
      // A louvre is put in so that the light passes it; whether it starts shut is up to `flip`.
      pieces.set(cell, { ...part, slant: part.type === 'louvre' ? trace(p, pieces).steps.find((s) => s.cell === cell).dir % 2 : int(2) });
      const reached = new Set(trace(p, pieces).steps.map((s) => s.cell));
      ok = [...pieces.keys()].every((c) => reached.has(c));
      if (!ok) pieces.delete(cell);
    }
    if (!ok) return null;
  }
  const end = trace(p, pieces), before = new Set();
  for (const [cell, x] of pieces) if (x.bolted) p.bolted.push({ cell, type: x.type, slant: x.flip ? 1 - x.slant : x.slant });
  p.bolted.sort((a, b) => a.cell - b.cell);
  for (const s of trace(p, board(p)).steps) before.add(s.cell * 2 + s.light);
  // Flowers go where the light only comes once pieces are in place, and mostly towards the ends of its path.
  const spots = [...new Map(end.steps.filter((s) => !pieces.has(s.cell) && !before.has(s.cell * 2 + s.light)).map((s) => [s.cell, s])).values()].sort((a, b) => b.at - a.at);
  const crossed = new Map();
  for (const s of end.steps) crossed.set(s.cell, (crossed.get(s.cell) ?? new Set()).add(s.light));
  for (const s of spots) {
    if (p.flowers.length === spec.flowers) break;
    if (crossed.get(s.cell).size > 1 || p.flowers.some((l) => near(p, l.cell, s.cell))) continue;
    if (p.flowers.length && rnd() < 0.45) continue;
    p.flowers.push({ cell: s.cell, light: s.light });
  }
  if (p.flowers.length < spec.flowers || (spec.moon && new Set(p.flowers.map((l) => l.light)).size < 2)) return null;
  p.flowers.sort((a, b) => a.cell - b.cell);
  return p;
}
const near = (p, a, b) => a === b || [0, 1, 2, 3].some((d) => ahead(p, a, d) === b);

/** What makes a puzzle hard, measured from the solver's search. */
export function measure(p, r) {
  const s = r.solutions[0];
  const t = trace(p, board(p, new Map(s.placed), new Set(s.turned)));
  const path = t.steps.length;
  const difficulty = 4 * r.moves + 1.6 * Math.log2(1 + r.ends) + 1.2 * Math.log2(1 + r.near) + 0.25 * path - 2 * (r.solutions.length - 1) + 1.5 * (p.windows.length - 1) + 1.5 * p.tray.half;
  return { moves: r.moves, path, routes: r.ends, near: r.near, solutions: r.solutions.length, difficulty: Math.round(difficulty * 10) / 10 };
}

/** Checks a puzzle against its weekday's plan. Returns its measures, or null when it isn't good enough. */
export function judge(p, spec, maxEnds = 400000) {
  const want = spec.mirrors + spec.halves + spec.flips + (spec.louvreFlips ?? 0);
  if (trace(p, board(p)).lit.size > 0) return null;
  let r;
  try { r = solve(p, want, { maxSolutions: 60, maxEnds }); } catch (e) { if (e instanceof RangeError) return null; throw e; }
  if (!r || r.moves !== want || r.solutions.length > MAX_SOLUTIONS) return null;
  return { ...measure(p, r), answer: r.solutions };
}

/** The best few puzzles for a day, nearest to the weekday's difficulty first. Same date, same list, everywhere. */
export function candidates(day, { keep = 3, good = 10, tries = 6000 } = {}) {
  const spec = WEEK[weekday(day)], rnd = random(`slantlight ${VERSION} ${day}`), found = [];
  for (let i = 0; i < tries && found.length < good; i++) {
    const p = sketch(spec, rnd), m = p && judge(p, spec);
    if (m) found.push({ p: { ...p, moves: m.moves, solutions: m.answer }, m, order: found.length });
  }
  return found.sort((a, b) => Math.abs(a.m.difficulty - spec.goal) - Math.abs(b.m.difficulty - spec.goal) || a.order - b.order).slice(0, keep);
}

// --- practice: as many puzzles as you like, from a level and a seed ---
export const LEVELS = [
  { id: 'easy', name: 'Easy', specs: [WEEK[0], WEEK[1]], range: [22, 36] },
  { id: 'medium', name: 'Medium', specs: [
    { size: 7, mirrors: 3, halves: 0, bolted: 1, flips: 0, boltedHalf: 1, louvres: 1, louvreFlips: 1, moon: 0, flowers: 4, walls: [4, 8] },
    { size: 7, mirrors: 3, halves: 0, bolted: 1, flips: 0, boltedHalf: 0, louvres: 2, louvreFlips: 1, moon: 0, flowers: 3, walls: [3, 7] }], range: [34, 46] },
  { id: 'hard', name: 'Hard', specs: [
    { size: 7, mirrors: 3, halves: 1, bolted: 1, flips: 0, boltedHalf: 0, louvres: 2, louvreFlips: 1, moon: 0, flowers: 4, walls: [4, 8] },
    { size: 7, mirrors: 4, halves: 0, bolted: 1, flips: 0, boltedHalf: 0, louvres: 2, louvreFlips: 1, moon: 1, flowers: 4, walls: [4, 8] }], range: [45, 58] },
  { id: 'expert', name: 'Expert', specs: [
    { size: 7, mirrors: 4, halves: 1, bolted: 1, flips: 0, boltedHalf: 0, louvres: 2, louvreFlips: 1, moon: 1, flowers: 5, walls: [5, 8] },
    { size: 7, mirrors: 3, halves: 1, bolted: 2, flips: 1, boltedHalf: 1, louvres: 1, louvreFlips: 1, moon: 1, flowers: 5, walls: [5, 8] }], range: [58, 80] },
];
/** The practice puzzle of a level and a seed: always the same one, so a link can be shared. */
export function practice(level, seed) {
  const { specs, range } = LEVELS.find((l) => l.id === level), rnd = random(`slantlight practice 1 ${level} ${seed}`), spec = specs[Math.floor(rnd() * specs.length)];
  for (let i = 0; i < 40000; i++) {
    const p = sketch(spec, rnd), m = p && judge(p, spec, 250000);
    if (m && m.difficulty >= range[0] && m.difficulty <= range[1]) return { ...p, moves: m.moves, solutions: m.answer };
  }
  throw new Error('no puzzle found');
}

/** How alike two puzzles are, 0 to 1, whichever way either is turned or mirrored. */
export function likeness(a, b) {
  if (a.w !== b.w) return 0;
  const n = a.w, marks = (p, f) => new Set([...p.walls.map((c) => `w${f(c)}`), ...p.flowers.map((l) => `l${f(l.cell)}`), ...p.bolted.map((x) => `b${f(x.cell)}`), ...p.windows.map((w) => `i${f(w.cell)}`)]);
  const base = marks(a, (c) => c);
  let best = 0;
  for (let k = 0; k < 8; k++) {
    const other = marks(b, (c) => { let x = c % n, y = Math.floor(c / n); if (k & 4) x = n - 1 - x; for (let i = 0; i < (k & 3); i++) [x, y] = [n - 1 - y, x]; return y * n + x; });
    let same = 0;
    for (const m of base) if (other.has(m)) same++;
    best = Math.max(best, same / (base.size + other.size - same));
  }
  return best;
}
