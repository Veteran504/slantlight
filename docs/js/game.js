/** One game in progress: what the player did, what it cost and how to take it back. No display code. */
import { board, isOpen, trace } from './rules.js';

export class Game {
  constructor(puzzle, saved) {
    this.p = puzzle;
    this.placed = new Map(); this.turned = new Set();
    this.moves = 0; this.hints = 0; this.ms = 0; this.done = false; this.past = [];
    /** The piece just put down: aiming it or taking it back is still part of the same move. */
    this.fresh = null;
    if (saved) this.restore(saved);
  }
  get left() {
    const n = { ...this.p.tray };
    for (const x of this.placed.values()) n[x.type]--;
    return n;
  }
  get pieces() { return board(this.p, this.placed, this.turned); }
  get light() { return trace(this.p, this.pieces); }

  #remember() { this.past.push({ placed: [...this.placed], turned: [...this.turned], fresh: this.fresh }); if (this.past.length > 300) this.past.shift(); }
  #did() { if (this.light.solved) this.done = true; return true; }

  put(cell, type, slant = 0) {
    if (this.done || !isOpen(this.p, cell) || this.placed.has(cell) || !(this.left[type] > 0)) return false;
    this.#remember();
    this.placed.set(cell, { type, slant }); this.moves++; this.fresh = cell;
    return this.#did();
  }
  turn(cell) {
    if (this.done) return false;
    const mine = this.placed.get(cell), bolted = this.p.bolted.some((b) => b.cell === cell);
    if (!mine && !bolted) return false;
    this.#remember();
    if (this.fresh !== cell) { this.moves++; this.fresh = cell; }
    if (mine) this.placed.set(cell, { ...mine, slant: 1 - mine.slant });
    else if (!this.turned.delete(cell)) this.turned.add(cell);
    return this.#did();
  }
  lift(cell) {
    if (this.done || !this.placed.has(cell)) return false;
    this.#remember();
    this.placed.delete(cell);
    this.fresh = null;
    return this.#did();
  }
  carry(from, to) {
    const x = this.placed.get(from);
    if (this.done || !x || from === to || !isOpen(this.p, to) || this.placed.has(to)) return false;
    this.#remember();
    this.placed.delete(from); this.placed.set(to, x);
    if (this.fresh !== from) this.moves++;
    this.fresh = to;
    return this.#did();
  }
  undo() {
    const b = this.past.pop();
    if (this.done || !b) return false;
    this.placed = new Map(b.placed); this.turned = new Set(b.turned); this.fresh = b.fresh;
    return true;
  }
  /** Clears the board. The moves already made still count. */
  reset() {
    if (this.done || (!this.placed.size && !this.turned.size)) return false;
    this.#remember();
    this.placed.clear(); this.turned.clear(); this.fresh = null;
    return true;
  }
  /** Points at one square without saying which way a piece goes: {cell, text}. Uses the shortest solution closest to the board. */
  hint() {
    if (this.done) return null;
    const right = (s) => s.placed.filter(([c, x]) => this.placed.get(c)?.type === x.type).length * 2 + s.placed.filter(([c]) => this.placed.has(c)).length + s.turned.filter((c) => this.turned.has(c)).length;
    const s = [...this.p.solutions].sort((a, b) => right(b) - right(a))[0], want = new Map(s.placed);
    const stray = [...this.placed.keys()].find((c) => !want.has(c));
    // Start where the light already is, so that following a hint shows something.
    const lit = new Set(this.light.steps.map((x) => x.cell)), todo = s.placed.filter(([c]) => !this.placed.has(c));
    const missing = todo.find(([c]) => lit.has(c)) ?? todo[0], turn = this.p.bolted.filter((b) => s.turned.includes(b.cell) !== this.turned.has(b.cell));
    const kind = s.placed.find(([c, x]) => this.placed.has(c) && this.placed.get(c).type !== x.type);
    const aim = s.placed.find(([c, x]) => this.placed.has(c) && this.placed.get(c).slant !== x.slant);
    const bolt = turn.find((b) => lit.has(b.cell)) ?? turn[0];
    let h = null;
    if (stray !== undefined && !(missing && this.left[missing[1].type] > 0)) h = { cell: stray, text: 'One of the shortest solutions leaves this square empty' };
    else if (missing && !(bolt && lit.has(bolt.cell) && !lit.has(missing[0]))) h = { cell: missing[0], text: 'One of your pieces belongs on this square' };
    else if (kind) h = { cell: kind[0], text: 'The other kind of piece belongs on this square' };
    else if (aim) h = { cell: aim[0], text: 'This piece should lean the other way' };
    else if (bolt) h = { cell: bolt.cell, text: bolt.type === 'louvre' ? 'This louvre should be turned' : 'This bolted piece should lean the other way' };
    // Asking again without changing anything gets the same answer for free.
    const now = JSON.stringify([[...this.placed], [...this.turned]]);
    if (h && this.hinted !== now) { this.hints++; this.hinted = now; }
    return h;
  }
  save() { return { placed: [...this.placed].map(([c, x]) => [c, x.type, x.slant]), turned: [...this.turned], moves: this.moves, hints: this.hints, ms: Math.round(this.ms), done: this.done }; }
  /** Takes over a saved game only if all of it makes sense for this puzzle. */
  restore(s) {
    const count = (n) => Number.isInteger(n) && n >= 0 && n < 1e9;
    if (!s || typeof s !== 'object' || !Array.isArray(s.placed) || !Array.isArray(s.turned) || ![s.moves, s.hints, s.ms].every(count)) return false;
    const placed = new Map(), left = { ...this.p.tray };
    for (const x of s.placed) {
      if (!Array.isArray(x) || !Number.isInteger(x[0]) || x[0] < 0 || x[0] >= this.p.w * this.p.h || !isOpen(this.p, x[0]) || placed.has(x[0]) || !(left[x[1]]-- > 0) || ![0, 1].includes(x[2])) return false;
      placed.set(x[0], { type: x[1], slant: x[2] });
    }
    if (!s.turned.every((c) => this.p.bolted.some((b) => b.cell === c))) return false;
    this.placed = placed; this.turned = new Set(s.turned); this.moves = s.moves; this.hints = s.hints; this.ms = s.ms;
    this.done = this.light.solved;
    return true;
  }
}
