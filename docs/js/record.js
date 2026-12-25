/** What is kept on the device: games in progress, results, streaks. Survives missing, blocked or damaged storage. */
import { addDays, dayOf, isDay, numberOf, today, weekday } from './dates.js';

export const KEY = 'slantlight';
/** How many practice addresses are remembered, so that solving one again doesn't count again. */
const DONE = 300;
const LEVELS = ['easy', 'medium', 'hard', 'expert'], TAUGHT = ['mirror', 'bolted', 'half', 'moon', 'louvre'];
const whole = (n) => Number.isInteger(n) && n >= 0 && n < 1e9;
const goodResult = (r) => r && typeof r === 'object' && whole(r.moves) && whole(r.ms) && whole(r.hints) && whole(r.fewest) && typeof r.onTime === 'boolean';

/** A saved game without its time, to see whether two are the same. */
export const layout = (g) => JSON.stringify([g.placed, g.turned, g.moves, g.hints, g.done]);

/** Keeps every sound part of saved data and drops the rest. */
export function clean(raw) {
  const out = { results: {}, games: {}, seen: [], practice: { solved: {}, done: [], now: null } };
  let d;
  try { d = JSON.parse(raw); } catch { return out; }
  if (!d || typeof d !== 'object') return out;
  for (const [day, r] of Object.entries(d.results ?? {})) if (isDay(day) && goodResult(r)) out.results[day] = { moves: r.moves, ms: r.ms, hints: r.hints, fewest: r.fewest, onTime: r.onTime };
  for (const [day, g] of Object.entries(d.games ?? {})) if (isDay(day) && g && typeof g === 'object') out.games[day] = g;
  const pr = d.practice;
  if (pr && typeof pr === 'object') {
    for (const l of LEVELS) if (whole(pr.solved?.[l])) out.practice.solved[l] = pr.solved[l];
    if (Array.isArray(pr.done)) out.practice.done = pr.done.filter((x) => typeof x === 'string' && /^[a-z]{4,6}-[a-z0-9]{1,12}$/.test(x)).slice(-DONE);
    const n = pr.now;
    if (n && typeof n === 'object' && LEVELS.includes(n.level) && /^[a-z0-9]{1,12}$/.test(n.seed) && typeof n.code === 'string' && n.code.length < 2000) out.practice.now = { level: n.level, seed: n.seed, code: n.code, game: n.game };
  }
  if (Array.isArray(d.seen)) out.seen = d.seen.filter((s) => typeof s === 'string').slice(0, 20);
  return out;
}

export class Record {
  constructor(storage) {
    this.storage = storage; this.kept = true;
    let raw = null;
    try { raw = storage.getItem(KEY); } catch { this.kept = false; }
    this.data = clean(raw);
  }
  /** Which of two saves of a board to go on with. Usually the stored one; when storing failed, ours, unless another tab has solved it or got further. */
  #newer(ours, theirs) { return !ours || !theirs ? ours ?? theirs : this.kept || theirs.done || (!ours.done && theirs.moves > ours.moves) ? theirs : ours; }
  /** Takes in what another tab has stored meanwhile. */
  read() {
    let stored = null;
    try { stored = clean(this.storage.getItem(KEY)); } catch { this.kept = false; return; }
    // Without storage, or after it was cleared, what this page knows is still the best there is.
    const d = this.data, p = stored.practice;
    this.data = { results: { ...d.results, ...stored.results }, games: Object.fromEntries([...new Set([...Object.keys(d.games), ...Object.keys(stored.games)])].map((day) => [day, this.#newer(d.games[day], stored.games[day])])), seen: [...new Set([...d.seen, ...stored.seen])],
      practice: { solved: { ...d.practice.solved, ...p.solved }, done: [...new Set([...d.practice.done, ...p.done])].slice(-DONE), now: this.kept || !d.practice.now ? p.now ?? d.practice.now : p.now?.level === d.practice.now.level && p.now.seed === d.practice.now.seed ? { ...d.practice.now, game: this.#newer(d.practice.now.game, p.now.game) } : d.practice.now } };
  }
  /** Applies one change to what is stored now, so that another tab's newer data is never overwritten. */
  #change(fn) {
    this.read();
    fn(this.data);
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); this.kept = true; } catch { this.kept = false; }
  }
  game(day) { return this.data.games[day]; }
  /** A solved day is never replaced by an unfinished board from another tab.
   *  `idle`: nothing was done here since the last time. Then only the time is new, and only if no other tab has played on. */
  keep(day, game, idle = false) {
    this.#change((d) => {
      const old = d.games[day];
      if (idle) { if (old && layout(old) === layout(game)) old.ms = Math.max(old.ms, game.ms); } else if (game.done || !(old?.done && d.results[day])) d.games[day] = game;
    });
  }
  /** Only the first result of a day counts. */
  finish(day, result) { this.#change((d) => { d.results[day] ??= result; }); }
  /** The practice puzzle on the board. Only the latest one is kept, and a solved one never pushes out one that is still open. */
  practise({ level, seed, code }, game, idle = false) {
    this.#change(({ practice: p }) => {
      const same = p.now?.level === level && p.now.seed === seed;
      if (idle) { if (same && p.now.game && layout(p.now.game) === layout(game)) p.now.game.ms = Math.max(p.now.game.ms, game.ms); } else if (same || !p.now || !game.done || p.now.game?.done) p.now = { level, seed, code, game };
    });
  }
  /** Called by the move that solves a practice puzzle. The same address counts once. */
  solvedPractice({ level, seed }) { this.#change(({ practice: p }) => { const id = `${level}-${seed}`; if (p.done.includes(id)) return; p.done = [...p.done, id].slice(-DONE); p.solved[level] = (p.solved[level] ?? 0) + 1; }); }
  /** Adds what a link from another device holds. Results that are here already stay; they only learn that the day was solved on time. */
  add({ results, solved, seen }) {
    this.#change((d) => {
      for (const [day, r] of Object.entries(results)) if (!d.results[day]) d.results[day] = r; else if (r.onTime) d.results[day] = { ...d.results[day], onTime: true };
      for (const l of LEVELS) if ((solved[l] ?? 0) > (d.practice.solved[l] ?? 0)) d.practice.solved[l] = solved[l];
      d.seen = [...new Set([...d.seen, ...seen])];
    });
  }
  see(what) { if (!this.data.seen.includes(what)) this.#change((d) => { if (!d.seen.includes(what)) d.seen.push(what); }); }
  saw(what) { return this.data.seen.includes(what); }
}

/** Streaks count days solved on the day itself. Today still being open doesn't break one. */
export function streaks(results, today) {
  const on = (d) => results[d]?.onTime === true;
  let now = 0;
  for (let d = on(today) ? today : addDays(today, -1); on(d); d = addDays(d, -1)) now++;
  let best = 0, run = 0, prev = null;
  for (const d of Object.keys(results).filter(on).sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return { now, best };
}
export function summary(results, today) {
  const all = Object.values(results), sorted = all.map((r) => r.ms).sort((a, b) => a - b);
  return { solved: all.length, fewest: all.filter((r) => r.moves <= r.fewest).length, unaided: all.filter((r) => !r.hints).length, median: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null, ...streaks(results, today) };
}
export const clock = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The text to share. It says how it went and nothing about where anything goes. */
export function shareText(day, puzzle, r, streak, url, title = `Slantlight ${numberOf(day)}, ${DAYS[weekday(day)]}`) {
  const extra = r.moves - r.fewest;
  const lines = [title, puzzle.flowers.map((f) => (f.light ? '💠' : '🌻')).sort().join(''),
    `${extra <= 0 ? '⭐ ' : ''}${count(r.moves, 'move')}${extra <= 0 ? ', the fewest possible' : ` (fewest ${r.fewest})`}`,
    `⏱️ ${clock(r.ms)}${r.hints ? ` · 💡 ${count(r.hints, 'hint')}` : ''}${r.onTime && streak > 1 ? ` · 🔥 ${streak} days` : ''}`, url];
  return lines.filter(Boolean).join('\n');
}

// --- taking everything to another device, in a link ---
/** Results, practice counts and lessons as a short text: small numbers, each in as few bytes as it needs, and a check sum at the end. */
export function pack({ results, practice, seen }) {
  const out = [1], put = (n) => { while (n > 127) { out.push((n % 128) + 128); n = Math.floor(n / 128); } out.push(n); };
  put(TAUGHT.reduce((n, id, i) => n + (seen.includes(id) ? 2 ** i : 0), 0));
  for (const l of LEVELS) put(practice.solved[l] ?? 0);
  let last = 0;
  for (const day of Object.keys(results).sort()) { const r = results[day], n = numberOf(day); put(n - last); put(r.fewest); put(r.moves); put(Math.floor(r.ms / 1000)); put(r.hints * 2 + Number(r.onTime)); last = n; }
  out.push(out.reduce((x, y) => (x * 31 + y) % 251, 7));
  return btoa(out.map((n) => String.fromCharCode(n)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** What a link holds, or null if it is damaged, cut off or can't be true. Tomorrow is possible: it may be that already where the link was made.
 *  Later days (from a device whose clock was wrong) are skipped. */
export function unpack(text, now = today()) {
  let b;
  const latest = numberOf(now) + 1;
  try { b = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); } catch { return null; }
  if (b.length < 7 || b[0] !== 1 || b.at(-1) !== b.slice(0, -1).reduce((x, y) => (x * 31 + y) % 251, 7)) return null;
  let i = 1;
  const end = b.length - 1, get = () => { let n = 0, f = 1; for (;;) { if (i >= end || f > 2 ** 35) throw new RangeError('cut off'); const x = b[i++]; n += (x % 128) * f; f *= 128; if (x < 128) return n; } };
  try {
    const bits = get(), out = { seen: TAUGHT.filter((_, k) => Math.floor(bits / 2 ** k) % 2), solved: Object.fromEntries(LEVELS.map((l) => [l, get()])), results: {} };
    for (let n = 0; i < end;) { n += get(); const fewest = get(), moves = get(), ms = get() * 1000, h = get(), r = { moves, ms, hints: Math.floor(h / 2), fewest, onTime: h % 2 === 1 }; if (n > latest) continue; if (n < 1 || out.results[dayOf(n)] || r.fewest < 1 || r.moves < r.fewest || !goodResult(r)) return null; out.results[dayOf(n)] = r; }
    return Object.values(out.solved).every(whole) ? out : null;
  } catch { return null; }
}
