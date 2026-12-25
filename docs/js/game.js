/** One game in progress: what the player did, what it cost and how to take it back. No display code. */
import { board, isOpen, trace } from './rules.js';

export class Game {
  constructor(puzzle, saved) {
    this.p = puzzle;
    this.placed = new Map(); this.turned = new Set();
    this.moves = 0; this.hints = 0; this.ms = 0; this.done = false; this.past = [];
    /** The piece just put down: aiming it or taking it back is still part of the same move. */
    this.fresh = null;
    /** The piece whose turn cost the last move: taking it back right after gives that move back, since taking back is free. */
    this.paid = null;
    /** The kind of piece just taken back while it was still fresh: putting it down elsewhere is still the same move, as it is when dragged. */
    this.hand = null;
    if (saved) this.restore(saved);
  }
  get left() {
    const n = { ...this.p.tray };
    for (const x of this.placed.values()) n[x.type]--;
    return n;
  }
  get pieces() { return board(this.p, this.placed, this.turned); }
  get light() { return trace(this.p, this.pieces); }

  #remember() { this.past.push({ placed: [...this.placed], turned: [...this.turned], fresh: this.fresh, hand: this.hand }); if (this.past.length > 300) this.past.shift(); }
  #layout() { return JSON.stringify([[...this.placed], [...this.turned]]); }
  #did() { if (this.light.solved) this.done = true; return true; }

  put(cell, type, slant = 0) {
    if (this.done || !isOpen(this.p, cell) || this.placed.has(cell) || !(this.left[type] > 0)) return false;
    this.#remember();
    this.placed.set(cell, { type, slant }); if (this.hand !== type) this.moves++; this.fresh = cell; this.paid = null; this.hand = null;
    return this.#did();
  }
  turn(cell) {
    if (this.done) return false;
    const mine = this.placed.get(cell), bolted = this.p.bolted.some((b) => b.cell === cell);
    if (!mine && !bolted) return false;
    this.#remember(); this.hand = null;
    if (this.fresh !== cell) { this.moves++; this.fresh = cell; this.paid = mine ? cell : null; }
    if (mine) this.placed.set(cell, { ...mine, slant: 1 - mine.slant });
    else if (!this.turned.delete(cell)) this.turned.add(cell);
    return this.#did();
  }
  lift(cell) {
    if (this.done || !this.placed.has(cell)) return false;
    this.#remember();
    this.hand = this.fresh === cell && this.paid !== cell ? this.placed.get(cell).type : null;
    this.placed.delete(cell);
    if (this.paid === cell) { this.moves--; this.past.at(-1).refund = true; }
    this.fresh = null; this.paid = null;
    return this.#did();
  }
  carry(from, to) {
    const x = this.placed.get(from);
    if (this.done || !x || from === to || !isOpen(this.p, to) || this.placed.has(to)) return false;
    this.#remember();
    this.placed.delete(from); this.placed.set(to, x);
    if (this.fresh !== from) this.moves++;
    this.fresh = to; this.paid = null; this.hand = null;
    return this.#did();
  }
  undo() {
    const b = this.past.pop();
    if (this.done || !b) return false;
    this.placed = new Map(b.placed); this.turned = new Set(b.turned); this.fresh = b.fresh; this.hand = b.hand; this.paid = null;
    if (b.refund) this.moves++; // the turn is back, and so is its price
    return true;
  }
  /** Clears the board. The moves already made still count. */
  reset() {
    if (this.done || (!this.placed.size && !this.turned.size)) return false;
    this.#remember();
    this.placed.clear(); this.turned.clear(); this.fresh = null; this.hand = null;
    return true;
  }
  /** Points at one square without saying which way a piece goes: {cell, text}. Uses the shortest solution closest to the board. */
  hint() {
    if (this.done) return null;
    // The solution that agrees best with what is on the board: square, kind and lean, and no bolted piece turned in vain.
    const right = (s) => s.placed.reduce((n, [c, x]) => { const y = this.placed.get(c); return n + (y ? 1 + 2 * (y.type === x.type) + 2 * (y.type === x.type && y.slant === x.slant) : 0); }, 0)
      + [...this.turned].reduce((n, c) => n + (s.turned.includes(c) ? 5 : -5), 0);
    const s = [...this.p.solutions].sort((a, b) => right(b) - right(a))[0], want = new Map(s.placed);
    const wrong = (c) => {
      const x = this.placed.get(c), y = want.get(c), b = this.p.bolted.find((q) => q.cell === c);
      if (b) return s.turned.includes(c) !== this.turned.has(c) ? (b.type === 'louvre' ? 'This louvre should be turned' : 'This bolted piece should lean the other way') : null;
      if (x && !y) return 'One of the shortest solutions leaves this square empty';
      if (!x && y) return this.left[y.type] > 0 ? 'One of your pieces belongs on this square' : null;
      if (x && x.type !== y.type) return 'The other kind of piece belongs on this square';
      return x && x.slant !== y.slant ? 'This piece should lean the other way' : null;
    };
    // The first thing the light meets that isn't as it should be; only then what lies in the dark.
    const order = [...new Set([...this.light.steps.map((x) => x.cell), ...this.placed.keys(), ...want.keys(), ...s.turned, ...this.turned])];
    const cell = order.find((c) => wrong(c)), h = cell === undefined ? null : { cell, text: wrong(cell) };
    // Asking again without changing anything gets the same answer for free.
    const now = this.#layout();
    if (h && this.hinted !== now) { this.hints++; this.hinted = now; }
    return h;
  }
  save() { return { placed: [...this.placed].map(([c, x]) => [c, x.type, x.slant]), turned: [...this.turned], moves: this.moves, hints: this.hints, ms: Math.round(this.ms), done: this.done, fresh: this.fresh, paid: this.paid, hand: this.hand, hinted: this.hinted === this.#layout() }; }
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
    // What was still free stays free after the page was reloaded.
    this.fresh = placed.has(s.fresh) || this.p.bolted.some((b) => b.cell === s.fresh) ? s.fresh : null;
    this.paid = this.fresh !== null && placed.has(s.paid) && s.paid === s.fresh ? s.paid : null;
    this.hand = this.fresh === null && Object.hasOwn(this.p.tray, s.hand ?? '') ? s.hand : null;
    if (s.hinted === true) this.hinted = this.#layout();
    return true;
  }
}
