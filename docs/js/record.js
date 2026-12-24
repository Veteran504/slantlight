/** What is kept on the device: games in progress, results, streaks. Survives missing, blocked or damaged storage. */
import { addDays, isDay, numberOf, weekday } from './dates.js';

const KEY = 'slantlight';
const whole = (n) => Number.isInteger(n) && n >= 0 && n < 1e9;
const goodResult = (r) => r && typeof r === 'object' && whole(r.moves) && whole(r.ms) && whole(r.hints) && whole(r.fewest) && typeof r.onTime === 'boolean';

/** Keeps every sound part of saved data and drops the rest. */
export function clean(raw) {
  const out = { results: {}, games: {}, seen: [], practice: { solved: {}, now: null } };
  let d;
  try { d = JSON.parse(raw); } catch { return out; }
  if (!d || typeof d !== 'object') return out;
  for (const [day, r] of Object.entries(d.results ?? {})) if (isDay(day) && goodResult(r)) out.results[day] = { moves: r.moves, ms: r.ms, hints: r.hints, fewest: r.fewest, onTime: r.onTime };
  for (const [day, g] of Object.entries(d.games ?? {})) if (isDay(day) && g && typeof g === 'object') out.games[day] = g;
  const pr = d.practice;
  if (pr && typeof pr === 'object') {
    for (const l of ['easy', 'medium', 'hard', 'expert']) if (whole(pr.solved?.[l])) out.practice.solved[l] = pr.solved[l];
    const n = pr.now;
    if (n && typeof n === 'object' && ['easy', 'medium', 'hard', 'expert'].includes(n.level) && /^[a-z0-9]{1,12}$/.test(n.seed) && typeof n.code === 'string' && n.code.length < 2000) out.practice.now = { level: n.level, seed: n.seed, code: n.code, game: n.game };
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
  /** Applies one change to what is stored now, so that another tab's newer data is never overwritten. */
  #change(fn) {
    let stored = null;
    try { stored = clean(this.storage.getItem(KEY)); } catch { this.kept = false; }
    // Without storage, or after it was cleared, what this page knows is still the best there is.
    if (stored) this.data = { results: { ...this.data.results, ...stored.results }, games: { ...this.data.games, ...stored.games }, seen: [...new Set([...this.data.seen, ...stored.seen])], practice: { solved: { ...this.data.practice.solved, ...stored.practice.solved }, now: stored.practice.now ?? this.data.practice.now } };
    fn(this.data);
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); this.kept = true; } catch { this.kept = false; }
  }
  game(day) { return this.data.games[day]; }
  /** A solved day is never replaced by an unfinished board from another tab. */
  keep(day, game) { this.#change((d) => { if (game.done || !(d.games[day]?.done && d.results[day])) d.games[day] = game; }); }
  /** Only the first result of a day counts. */
  finish(day, result) { this.#change((d) => { d.results[day] ??= result; }); }
  /** The practice puzzle on the board. Only the latest one is kept, and a solved one never pushes out one that is still open. */
  practise({ level, seed, code }, game) {
    this.#change(({ practice: p }) => {
      const other = p.now && (p.now.level !== level || p.now.seed !== seed);
      if (!(game.done && other && !p.now.game?.done)) p.now = { level, seed, code, game };
    });
  }
  /** Called once, by the move that solves a practice puzzle. */
  solvedPractice(level) { this.#change(({ practice: p }) => { p.solved[level] = (p.solved[level] ?? 0) + 1; }); }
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
