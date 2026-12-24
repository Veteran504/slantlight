/** Finds every shortest solution by following the light: only a square the light reaches can matter,
 *  so each such square is decided once, when the light first gets there. The search is complete. */
import { ahead, turned } from './rules.js';

/** Searches all ways to light every flower with at most `budget` moves.
 *  Returns {solutions: [{placed: [[cell, {type, slant}]], turned: [cell]}], ends, near} */
export function search(p, budget, { maxSolutions = Infinity, maxEnds = Infinity } = {}) {
  const n = p.w * p.h, EMPTY = 0, WALL = 1, FLOWER = 2, BOLT = 3;
  const kind = new Uint8Array(n), info = new Int8Array(n).fill(-1);
  for (const c of p.walls) kind[c] = WALL;
  p.flowers.forEach((l, i) => { kind[l.cell] = FLOWER; info[l.cell] = i; });
  p.bolted.forEach((b, i) => { kind[b.cell] = BOLT; info[b.cell] = i; });
  // choice: 0 undecided, 1 left empty, 2 mirror /, 3 mirror \, 4 half /, 5 half \   (bolted: 1 as it is, 2 turned)
  const choice = new Uint8Array(n), seen = new Uint8Array(n * 8), litCount = new Uint8Array(p.flowers.length);
  const next = new Int16Array(n * 4);
  for (let c = 0; c < n; c++) for (let d = 0; d < 4; d++) next[c * 4 + d] = ahead(p, c, d);
  let lit = 0, ends = 0, near = 0;
  const solutions = [];
  const need = p.flowers.length;

  // pending: linked list of beams waiting to enter a square: {cell, dir, light, rest}
  const after = (cell, dir, light, rest) => { const c = next[cell * 4 + dir]; return c < 0 ? rest : { cell: c, dir, light, rest }; };
  function go(pending, moves, mirrors, halves) {
    const trail = [];
    const undo = () => { for (let i = trail.length - 1; i >= 0; i--) { const t = trail[i]; if (t >= 0) seen[t] = 0; else if (--litCount[-t - 1] === 0) lit--; } };
    while (pending) {
      const { cell, dir, light } = pending;
      pending = pending.rest;
      if (kind[cell] === WALL) continue;
      const key = cell * 8 + dir * 2 + light;
      if (seen[key]) continue;
      seen[key] = 1; trail.push(key);
      if (kind[cell] === FLOWER) {
        const i = info[cell];
        if (p.flowers[i].light === light) { if (litCount[i]++ === 0) lit++; trail.push(-i - 1); }
        pending = after(cell, dir, light, pending);
        continue;
      }
      const pass = (type, slant) => { if (type === 'louvre') return dir % 2 === slant ? after(cell, dir, light, pending) : pending; const r = after(cell, turned(dir, slant), light, pending); return type === 'half' ? after(cell, dir, light, r) : r; };
      if (kind[cell] === BOLT) {
        const b = p.bolted[info[cell]];
        if (choice[cell]) { pending = pass(b.type, choice[cell] === 2 ? 1 - b.slant : b.slant); continue; }
        if (moves === budget) { pending = pass(b.type, b.slant); continue; }
        choice[cell] = 1; go(pass(b.type, b.slant), moves, mirrors, halves);
        choice[cell] = 2; go(pass(b.type, 1 - b.slant), moves + 1, mirrors, halves);
        choice[cell] = 0; undo(); return;
      }
      const c = choice[cell];
      if (c > 1) { pending = pass(c > 3 ? 'half' : 'mirror', c & 1); continue; }
      if (c === 1 || moves === budget || (!mirrors && !halves)) { pending = after(cell, dir, light, pending); continue; }
      choice[cell] = 1; go(after(cell, dir, light, pending), moves, mirrors, halves);
      if (mirrors) for (const s of [0, 1]) { choice[cell] = 2 + s; go(pass('mirror', s), moves + 1, mirrors - 1, halves); }
      if (halves) for (const s of [0, 1]) { choice[cell] = 4 + s; go(pass('half', s), moves + 1, mirrors, halves - 1); }
      choice[cell] = 0; undo(); return;
    }
    if (++ends > maxEnds) throw new RangeError('too many positions');
    if (lit === need) {
      const s = { placed: [], turned: [] };
      for (let c = 0; c < n; c++) {
        if (kind[c] === EMPTY && choice[c] > 1) s.placed.push([c, { type: choice[c] > 3 ? 'half' : 'mirror', slant: choice[c] & 1 }]);
        if (kind[c] === BOLT && choice[c] === 2) s.turned.push(c);
      }
      solutions.push(s);
      if (solutions.length > maxSolutions) throw new RangeError('too many solutions');
    } else if (lit === need - 1) near++;
    undo();
  }
  let start = null;
  for (const w of [...p.windows].reverse()) start = { cell: w.cell, dir: w.dir, light: w.light, rest: start };
  go(start, 0, p.tray.mirror, p.tray.half);
  return { solutions, ends, near };
}

/** The fewest moves that solve the puzzle, with every solution of that length; null if there is none within `max`. */
export function solve(p, max = 9, limits) {
  for (let moves = 0; moves <= max; moves++) {
    const r = search(p, moves, limits);
    if (r.solutions.length) return { moves, ...r };
  }
  return null;
}
