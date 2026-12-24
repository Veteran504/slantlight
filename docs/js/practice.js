/** Practice puzzles for the page: made in a worker where possible, with the next one ready in advance. */
export const LEVELS = [
  { id: 'easy', name: 'Easy', about: '3 or 4 moves, mirrors only' },
  { id: 'medium', name: 'Medium', about: '4 moves, with louvres' },
  { id: 'hard', name: 'Hard', about: '5 moves, with half-mirrors or moonlight' },
  { id: 'expert', name: 'Expert', about: '6 moves, everything at once' },
];
export const levelOf = (id) => LEVELS.find((l) => l.id === id);
export const newSeed = () => Math.floor(Math.random() * 36 ** 5).toString(36).padStart(5, '0');
const HASH = /^practice-(easy|medium|hard|expert)-([a-z0-9]{1,12})$/;
export const fromHash = (h) => { const m = HASH.exec(h); return m && { level: m[1], seed: m[2] }; };
export const toHash = ({ level, seed }) => `practice-${level}-${seed}`;

const waiting = new Map(), ready = new Map();
let worker;
function start() {
  if (worker !== undefined) return;
  try {
    worker = new Worker(new URL('./maker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const k = `${data.level}-${data.seed}`; waiting.get(k)?.(data.code); waiting.delete(k); };
    // An older browser without module workers: make them here instead.
    worker.onerror = () => { worker = null; for (const [k, done] of waiting) here(...k.split('-')).then(done); waiting.clear(); };
  } catch { worker = null; }
}
async function here(level, seed) {
  try {
    const [{ practice }, { encode }] = await Promise.all([import('./generator.js'), import('./codec.js')]);
    return encode(practice(level, seed));
  } catch { return null; }
}
/** The puzzle as text, or null if none could be made (offline before the first full visit, say). A failure is not remembered. */
export function make(level, seed) {
  const k = `${level}-${seed}`;
  if (!ready.has(k)) {
    start();
    const made = worker ? new Promise((done) => { waiting.set(k, done); worker.postMessage({ level, seed }); }) : here(level, seed);
    ready.set(k, made.then((code) => { if (!code) ready.delete(k); return code; }));
    if (ready.size > 12) ready.delete(ready.keys().next().value);
  }
  return ready.get(k);
}
const next = new Map();
/** Prepares the puzzle that comes after this one. */
export function prepare(level) { if (!next.has(level)) { const seed = newSeed(); next.set(level, seed); make(level, seed); } }
export function takeNext(level) { const seed = next.get(level) ?? newSeed(); next.delete(level); return seed; }
