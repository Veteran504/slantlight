import { addDays, dayOf, FIRST_DAY, isDay, msToMidnight, numberOf, today, weekday } from './dates.js';
import { puzzleOf } from './daily.js';
import { Game } from './game.js';
import { decode } from './codec.js';
import { LESSONS, lessonsFor } from './lessons.js';
import { fromHash, levelOf, LEVELS, make, prepare, takeNext, toHash } from './practice.js';
import { clock, DAYS, KEY, layout, pack, Record, shareText, streaks, summary, unpack } from './record.js';
import { bouquet, flowerArt } from './flowers.js';
import { scene, setTheme, theme, THEME_KEY, THEMES } from './themes.js';
import { BoardView, calm, pieceArt } from './view.js';

const $ = (id) => document.getElementById(id);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nice = (day) => `${DAYS[weekday(day)]} ${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}${day.slice(0, 4) === today().slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
const store = (() => { try { return window.localStorage; } catch { return { getItem() { throw 0; }, setItem() { throw 0; } }; } })();
const NAMES = { mirror: ['Mirror', 'Mirrors'], half: ['Half-mirror', 'Half-mirrors'] };
const dark = matchMedia('(prefers-color-scheme: dark)');
/** Dusk outside on days with moonlight, and whenever the device asks for dark. */
function sky() {
  document.documentElement.dataset.sky = dark.matches || game?.p.windows.some((w) => w.light) ? 'dusk' : 'day';
  const page = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = page;
}
dark.addEventListener('change', () => sky());

const record = new Record(store);
let game, day = null, lesson = null, selected = null, kind = 'mirror', knownToday = today(), ticking = null, winTimer = null, request = 0;
/** The day that was open when midnight passed: it stays playable, with a button to the new one. */
let leftOpen = null;
/** The first board of a visit is lit from outside in; later ones are simply there. */
let first = true, opening = true;

const view = new BoardView($('board'), $('sky'), { lift: takeBack });
/** Shows a line under the board. `more` is only read aloud. */
const say = (text, more = '') => { $('say').textContent = text; if (more) { const s = document.createElement('span'); s.className = 'aloud'; s.textContent = `. ${more}`; $('say').append(s); } };

// --- drawing ---
function draw(options) {
  const focus = document.activeElement, slot = focus?.closest?.('.slot')?.dataset.type;
  const ms = view.draw(game.pieces, { selected: game.done ? null : selected, ...options });
  const left = game.left, types = Object.keys(game.p.tray).filter((t) => game.p.tray[t]);
  $('moves').textContent = `${game.moves} ${game.moves === 1 ? 'move' : 'moves'}`;
  if (!(left[kind] > 0)) kind = left.mirror > 0 ? 'mirror' : left.half > 0 ? 'half' : kind;
  // The pieces lie in the tray themselves; a used one leaves its place empty.
  $('tray').innerHTML = types.map((t) => { const name = NAMES[t][game.p.tray[t] === 1 ? 0 : 1]; return `<button type="button" class="slot" data-type="${t}" ${types.length > 1 ? `aria-pressed="${kind === t && left[t] > 0}"` : ''} aria-label="${name}, ${left[t]} left" ${left[t] && !game.done ? '' : 'disabled'}>
    <span class="lie">${Array.from({ length: game.p.tray[t] }, (_, i) => `<svg viewBox="-24 -24 48 48" aria-hidden="true" fill="none">${i < left[t] ? pieceArt(t, 0, false) : '<path class="gone" d="M-16 16L16 -16"/>'}</svg>`).join('')}</span><span>${name}</span></button>`; }).join('');
  $('back').disabled = game.done || !game.placed.has(selected);
  $('undo').disabled = game.done || !game.past.length;
  $('reset').disabled = game.done || (!game.placed.size && !game.turned.size);
  $('hint').disabled = game.done;
  // Once it is solved there is nothing left to put down.
  document.querySelector('.tools').hidden = $('tray').hidden = game.done && !lesson;
  // The tray was drawn anew and buttons may have gone dim: keyboard focus must not get lost.
  if (slot) $('tray').querySelector(`[data-type=${slot}]:not(:disabled)`)?.focus({ preventScroll: true });
  if ((slot && !document.activeElement?.closest('.slot')) || (focus?.disabled && focus.closest('.tools'))) view.focusBoard();
  return ms;
}
function acted(ok) {
  if (!ok) return;
  view.mark(null);
  const ms = draw(), left = game.p.flowers.length - game.light.lit.size;
  startClock(); keep();
  if (game.done) win(ms); else say(progress());
}
/** Time spent looking, before anything was done. Only for this visit: the calendar should not show a day as begun for it. */
const thought = { key: () => `slantlight ${game.day ?? toHash(game.practice)}`, save() { try { sessionStorage.setItem(this.key(), Math.round(game.ms)); } catch { /* then not */ } }, load() { try { return Math.max(0, Number(sessionStorage.getItem(this.key()))) || 0; } catch { return 0; } } };
/** Only the latest practice puzzle is kept for good. This tab also remembers its own, for a reload while another tab plays a different one. */
const mine = { save(g) { try { sessionStorage.setItem('slantlight practice', JSON.stringify({ at: toHash(game.practice), g })); } catch { /* then not */ } }, load(at) { try { const m = JSON.parse(sessionStorage.getItem('slantlight practice')); return m?.at === at ? m.g : undefined; } catch { return undefined; } } };
/** Saves the game. A game knows its own day; a lesson has none and is never saved. */
function keep() {
  if (game && (game.day || game.practice) && !game.replay && !game.moves && !game.hints && !game.done) thought.save();
  // A puzzle played again is for fun: the first result stays.
  // The solved board of a day that was first solved on another device is kept, so that it stays solved here.
  const again = game?.replay && !(game.done && game.day && !record.game(game.day)?.done);
  if (!game || again || !(game.moves || game.hints || game.done)) return;
  // A tab that was only looked at must not write over what another one has done since.
  const now = game.save(), idle = layout(now) === game.kept;
  if (game.day) record.keep(game.day, now, idle); else if (game.practice) { record.practise(game.practice, now, idle); mine.save(now); }
  game.kept = layout(now);
}
/** Shows what another tab has done with the puzzle that is open here. */
function catchUp() {
  record.read();
  if (!game || lesson || game.replay || drag) return;
  const now = record.data.practice.now, theirs = game.day ? record.game(game.day) : game.practice && now?.level === game.practice.level && now.seed === game.practice.seed ? now.game : null;
  if (!theirs) return;
  if (layout(game.save()) === layout(theirs)) { game.ms = Math.max(game.ms, theirs.ms); return; }
  const other = new Game(game.p, theirs);
  if (layout(other.save()) !== layout(theirs)) return;
  stopClock(); clearTimeout(winTimer); selected = null;
  game = Object.assign(other, { day: game.day, practice: game.practice, kept: layout(theirs) });
  board(game.p, view.day, $('date').textContent, location.hash.slice(1));
}
addEventListener('storage', (e) => { if (e.key === KEY) catchUp(); if (e.key === THEME_KEY) { setTheme(e.newValue); sky(); } });
/** The day that counts for the streak: today, or the puzzle's own day when the clock was set back over midnight, as on a flight west. */
const current = () => { const next = addDays(today(), 1); const on = (d) => record.data.results[d]?.onTime; return on(next) && on(today()) ? next : today(); };

/** How far the puzzle is, in words. */
const progress = () => { const n = game.p.flowers.length, open = game.light.lit.size; return n === 1 ? 'The flower is still closed' : `${open} of ${n} flowers open`; };

// --- what the player does ---
function press(cell) {
  if (!game || game.done) return;
  const piece = game.pieces.get(cell);
  if (piece) { selected = piece.bolted ? null : cell; acted(game.turn(cell)); return; }
  if (view.buttons[cell].classList.contains('shut')) {
    const i = game.p.flowers.findIndex((f) => f.cell === cell);
    selected = null; draw({ still: true });
    say(i < 0 ? 'Planters stop the light' : game.light.lit.has(i) ? 'This flower is open. Light goes on through it' : `This flower opens for ${game.p.flowers[i].light ? 'moonlight' : 'sunlight'}`);
    return;
  }
  if (!(game.left[kind] > 0)) {
    say('Your tray is empty. Take a piece back, or drag one to another square');
    $('tray').classList.remove('nudge'); void $('tray').offsetWidth; $('tray').classList.add('nudge');
    return;
  }
  selected = cell;
  acted(game.put(cell, kind));
}
function takeBack(cell) { if (game.placed.has(cell)) { const t = game.placed.get(cell).type; if (game.lift(cell)) { selected = null; kind = t; acted(true); } } }
function undo() { if (game.undo()) { selected = null; acted(true); } }
function reset() { if (game.reset()) { selected = null; acted(true); if (game.moves && !lesson) say(`Cleared. ${game.moves === 1 ? 'Your move still counts' : `Your ${game.moves} moves still count`}`); } }
function hint() { const h = game.hint(); if (h) { startClock(); keep(); view.mark(h.cell); say(h.text, `Row ${Math.floor(h.cell / game.p.w) + 1}, column ${(h.cell % game.p.w) + 1}`); view.buttons[h.cell].scrollIntoView?.({ block: 'nearest' }); } }

/** Dragging works from the tray and between squares; a press without movement is a tap. */
function dragging(root, begin) {
  root.addEventListener('pointerdown', (e) => {
    if (e.button || drag || game.done) return;
    const from = begin(e);
    if (!from) return;
    drag = { ...from, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null };
  });
}
let drag = null;
/** After a drag the browser may still send a click for it, sometimes late. It is ignored until the next real press.
 *  Clicks from a keyboard or a screen reader have no press before them; their `detail` is 0. */
let dragged = false;
addEventListener('pointerdown', () => { dragged = false; }, true);
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 9) {
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'ghost';
    drag.ghost.style.width = `${view.cells.clientWidth / game.p.w}px`;
    drag.ghost.innerHTML = `<svg viewBox="-30 -30 60 60" fill="none">${pieceArt(drag.type, drag.slant, false)}</svg>`;
    document.body.append(drag.ghost); document.body.classList.add('dragging');
    if (drag.cell !== undefined) view.hold(drag.cell); else [...$('tray').querySelectorAll(`[data-type=${drag.type}] .lean`)].at(-1)?.classList.add('held');
  }
  if (!drag.ghost) return;
  drag.ghost.style.transform = `translate(${e.clientX}px,${e.clientY - (e.pointerType === 'touch' ? 34 : 0)}px) translate(-50%,-50%)`;
  const c = view.cellAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? 34 : 0));
  if (drag.cell !== undefined && view.cellAt(e.clientX, e.clientY) !== drag.cell) drag.away = true;
  view.mark(c >= 0 && view.buttons[c].className === 'free' ? c : null);
});
function drop(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.ghost) return;
  d.ghost.remove(); document.body.classList.remove('dragging'); view.mark(null); view.hold(null); $('tray').querySelector('.held')?.classList.remove('held');
  dragged = true; catchUp();
  if (cancelled || game.done) return;
  // A finger that slid a little but never left its square or slot meant to tap.
  const finger = view.cellAt(e.clientX, e.clientY), slot = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot');
  if (d.cell !== undefined && finger === d.cell) { if (!d.away) press(d.cell); return; }
  if (d.cell === undefined && slot) { choose(slot.dataset.type); return; }
  const lifted = view.cellAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? 34 : 0)), c = lifted < 0 ? finger : lifted;
  if (c < 0) { if (d.cell !== undefined) takeBack(d.cell); return; }
  const ok = d.cell === undefined ? game.put(c, d.type, d.slant) : game.carry(d.cell, c);
  if (ok) { selected = c; acted(true); }
}
addEventListener('pointerup', (e) => drop(e, false));
addEventListener('pointercancel', (e) => drop(e, true));
addEventListener('click', (e) => { if (dragged && e.detail > 0) { e.stopPropagation(); e.preventDefault(); } }, true);
dragging(view.cells, (e) => { const cell = Number(e.target.dataset.cell), x = game.placed.get(cell); return x && { cell, ...x }; });
dragging($('tray'), (e) => { const type = e.target.closest('.slot')?.dataset.type; return type && game.left[type] > 0 && { type, slant: 0 }; });

view.cells.addEventListener('click', (e) => { const c = e.target.dataset.cell; if (c !== undefined) press(Number(c)); });
function choose(t) { kind = t; draw({ still: true }); $('tray').querySelector(`[data-type=${t}]`)?.focus(); }
$('tray').addEventListener('click', (e) => { const t = e.target.closest('.slot')?.dataset.type; if (t) choose(t); });
$('back').onclick = () => takeBack(selected);
$('undo').onclick = undo; $('reset').onclick = reset; $('hint').onclick = hint;
addEventListener('keydown', (e) => {
  if (!game) return;
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !document.querySelector('dialog[open]')) { undo(); e.preventDefault(); } return; }
  const k = e.key.toLowerCase(), types = Object.keys(game.p.tray).filter((t) => game.p.tray[t]);
  if (e.repeat) return;
  if (k === 'u') undo(); else if (k === 'r') reset(); else if (k === 'h') hint();
  else if ((k === '1' || k === '2') && types[k - 1] && game.left[types[k - 1]] > 0) { kind = types[k - 1]; draw({ still: true }); say(`${NAMES[kind][0]} chosen.`); }
});

// --- time ---
function startClock() { if (!ticking && !lesson && !game.done && document.visibilityState === 'visible') { let last = performance.now(); ticking = setInterval(() => { const n = performance.now(); if (n - lastSeen < 120e3) game.ms += Math.min(n - last, 2000); last = n; }, 500); } }
/** Thinking counts, a page left open doesn't: after two minutes without a sign of the player the clock waits. */
let lastSeen = 0;
for (const t of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'visibilitychange']) document.addEventListener(t, () => { lastSeen = performance.now(); }, { passive: true, capture: true });
function stopClock() { clearInterval(ticking); ticking = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { stopClock(); keep(); } else { catchUp(); if (game) startClock(); newDay(); } });
addEventListener('pagehide', keep);
function newDay() { const t = today(); if (t !== knownToday) { leftOpen = day; knownToday = t; $('fresh').hidden = Boolean(lesson) || !game?.day || day >= t; if (!$('fresh').hidden) $('today').hidden = true; } }
setInterval(() => { newDay(); countdown(); }, 1000);
function countdown() { const ms = msToMidnight() + (current() > today() ? 864e5 : 0), p = (n) => String(Math.floor(n)).padStart(2, '0'); $('next').textContent = `Next puzzle in ${p(ms / 36e5)}:${p((ms / 6e4) % 60)}:${p((ms / 1000) % 60)}`; }

// --- opening a puzzle ---
async function openDay(d, { lessons = true } = {}) {
  const asked = ++request;
  let p;
  try { p = await puzzleOf(d); } catch { say('This puzzle could not be loaded. Reload the page to try again.'); return; }
  if (asked !== request) return;
  keep(); record.read(); stopClock(); clearTimeout(winTimer);
  day = d; lesson = null; selected = null; kind = 'mirror';
  const todo = lessons ? lessonsFor(p, (id) => record.saw(id)) : [];
  if (todo.length) { teach(todo, 0, () => openDay(d, { lessons: false })); return; }
  game = new Game(p, record.game(d));
  game.day = d; game.kept = layout(game.save());
  // A solved board whose result was lost: what the board still knows is kept, but not as solved on its day.
  if (game.done && !record.data.results[d]) record.finish(d, { moves: game.moves, ms: game.ms, hints: game.hints, fewest: p.moves, onTime: false });
  // Solved on another device: this board is for playing it again.
  if (!game.done && record.data.results[d]) game.replay = true;
  $('number').textContent = `Puzzle ${numberOf(d)}`;
  board(p, d, nice(d), d === today() ? '' : d);
}
/** A practice puzzle, from the menu, a link or the last visit. */
async function openPractice({ level, seed }, { lessons = true } = {}) {
  record.read();
  const asked = ++request, last = record.data.practice.now, back = last?.level === level && last.seed === seed ? last : null;
  keep(); stopClock(); clearTimeout(winTimer);
  let p = null, code = back?.code;
  try { p = code && decode(code); } catch { code = null; }
  if (!p) {
    const slow = setTimeout(() => { if (asked === request) say('Growing a puzzle for you'); }, 250);
    code = await make(level, seed); clearTimeout(slow);
    if (asked !== request) return;
    if (!code) { say('This puzzle could not be made. Check your connection and choose Practice again'); return; }
    p = decode(code);
    // The board before this one stayed playable while the puzzle was being made.
    keep(); stopClock(); clearTimeout(winTimer); $('result').close();
  }
  lesson = null; selected = null; kind = 'mirror'; day = null;
  const todo = lessons ? lessonsFor(p, (id) => record.saw(id)) : [];
  if (todo.length) { teach(todo, 0, () => openPractice({ level, seed }, { lessons: false })); return; }
  game = new Game(p, back?.game ?? mine.load(toHash({ level, seed })));
  game.practice = { level, seed, code }; game.kept = layout(game.save());
  let h = 7; for (const c of level + seed) h = (h * 31 + c.charCodeAt(0)) % 1499;
  board(p, dayOf(h + 1), `Practice, ${levelOf(level).name.toLowerCase()}`, toHash({ level, seed }));
  prepare(level);
}
/** Shows a puzzle that is ready to be played (or was solved before). */
function board(p, flower, title, hash) {
  const past = !game.day || game.day < today();
  $('date').textContent = title; $('number').hidden = past; $('today').hidden = !past; $('today').textContent = game.day ? 'Today' : "Today's puzzle";
  if (!game.replay && !game.moves && !game.hints && !game.done) game.ms = Math.max(game.ms, thought.load());
  $('lesson').hidden = true; document.body.classList.remove('teaching');
  $('fresh').hidden = !game.day || day >= today() || day !== leftOpen;
  if (!$('fresh').hidden) $('today').hidden = true;
  if (location.hash !== (hash && `#${hash}`)) history.replaceState(null, '', location.pathname + location.search + (hash && `#${hash}`));
  sky(); view.rest(); view.show(p, flower); draw(first && !game.done ? { arrive: true } : { still: true }); first = false;
  $('result-open').hidden = $('after').hidden = !game.done;
  // The button that led here may be gone. Whoever uses the keyboard goes on at the board.
  const at = document.activeElement; if (!opening && (at === document.body || !at?.getClientRects().length)) view.focusBoard();
  opening = false;
  if (game.done) { view.celebrate(); say(solvedLine()); }
  else { lastSeen = performance.now(); startClock(); say(game.moves ? progress() : `Open ${p.flowers.length} flowers. Fewest moves: ${p.moves}`); }
}
function teach(list, i, then) {
  stopClock(); clearTimeout(winTimer); request++;
  const l = list[i];
  lesson = { list, i, then }; selected = null; kind = l.p.tray.half ? 'half' : 'mirror';
  game = new Game(l.p);
  document.body.classList.add('teaching');
  $('lesson').hidden = false; $('lesson-title').textContent = l.title; $('lesson-text').textContent = l.say; $('lesson').style.minHeight = ''; $('lesson-count').textContent = list.length > 1 ? `Lesson ${i + 1} of ${list.length}` : '';
  $('lesson-next').hidden = true; $('lesson-skip').hidden = false; $('result-open').hidden = $('after').hidden = true; $('fresh').hidden = true;
  $('date').textContent = 'Lesson'; $('number').textContent = `${i + 1} of ${list.length}`;
  sky(); view.rest(); view.show(l.p); draw(first ? { arrive: true } : { still: true }); first = false; say('');
}
function leaveLesson(all) {
  const { list, i, then } = lesson;
  for (const l of all ? list : [list[i]]) record.see(l.id);
  if (!all && i + 1 < list.length) teach(list, i + 1, then); else { lesson = null; then(); }
}
$('lesson-next').onclick = () => leaveLesson(false);
$('lesson-skip').onclick = () => leaveLesson(true);

/** The line under a solved puzzle, with the streak on the day itself. */
function solvedLine() { const n = streaks(record.data.results, current()).now; return `Every flower is open${game.day >= today() && n > 1 ? `. ${n} days in a row` : ''}`; }
/** The same puzzle once more. */
function replay() { const old = game; clearTimeout(winTimer); game = new Game(old.p); Object.assign(game, { day: old.day, practice: old.practice, replay: true, first: old.first ?? { moves: old.moves, ms: old.ms, hints: old.hints } }); selected = null; $('result').close(); board(old.p, view.day, $('date').textContent, location.hash.slice(1)); }
function win(ms) {
  stopClock(); selected = null;
  if (lesson) {
    winTimer = setTimeout(() => { view.celebrate(); $('lesson').style.minHeight = `${$('lesson').offsetHeight}px`; $('lesson-text').textContent = lesson.list[lesson.i].done; $('lesson-next').textContent = lesson.i + 1 < lesson.list.length ? 'Next lesson' : 'Play'; $('lesson-next').hidden = false; $('lesson-skip').hidden = true; $('lesson-next').focus(); say('Solved'); }, ms + 120);
    return;
  }
  if (game.practice && !game.replay) record.solvedPractice(game.practice);
  // It may have been solved elsewhere since this board was opened.
  if (game.day) { record.read(); if (record.data.results[day]) game.replay = true; }
  if (game.day && !game.replay) record.finish(day, { moves: game.moves, ms: Math.round(game.ms), hints: game.hints, fewest: game.p.moves, onTime: day >= today() });
  announced = false;
  keep(); say(solvedLine()); $('result-open').hidden = $('after').hidden = false;
  winTimer = setTimeout(() => { view.celebrate();
    // Not on top of something the player has opened meanwhile, and not twice.
    winTimer = setTimeout(() => { if (!announced && !document.querySelector('dialog[open]')) showResult(); }, calm() ? 300 : 1300); }, ms + 120);
}

// --- dialogs ---
const show = (id) => { const d = $(id); if (!d.open) d.showModal(); };
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { const r = d.getBoundingClientRect(), out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; if ((e.target === d && out) || e.target.closest('[data-close]')) d.close(); });
let announced = false;
function showResult() {
  announced = true;
  const daily = Boolean(game.day), r = (daily && !game.replay && record.data.results[day]) || { moves: game.moves, ms: game.ms, hints: game.hints, fewest: game.p.moves, onTime: false }, extra = r.moves - r.fewest;
  $('result-title').textContent = extra <= 0 ? 'Not a move wasted' : extra <= 3 ? 'All in bloom' : 'You got there';
  $('result-flowers').innerHTML = bouquet(game.p.flowers, view.day);
  $('again').textContent = daily ? 'Practice puzzles' : 'Next puzzle'; $('again').className = daily ? 'quiet' : 'main'; $('share').textContent = daily ? 'Share result' : 'Share this puzzle'; $('share').className = daily ? 'main' : 'quiet'; $('next').hidden = !daily;
  if (daily) $('share').after($('again')); else $('share').before($('again'));
  $('result-text').textContent = extra <= 0 ? `${r.moves} moves, the fewest possible` : `${r.moves} moves. The fewest possible is ${r.fewest}`;
  const run = streaks(record.data.results, current()).now;
  $('result-more').textContent = `${clock(r.ms)}, ${r.hints ? `${r.hints} ${r.hints === 1 ? 'hint' : 'hints'}` : 'no hints'}${daily && day >= today() && run ? `, ${run} ${run === 1 ? 'day' : 'days'} in a row` : ''}${game.replay ? `. Your first result, ${(daily && record.data.results[day] || game.first).moves} moves, is the one that is kept` : daily && !r.onTime && day < today() ? ". Past days don't count for your streak" : ''}`;
  $('plain').hidden = true;
  $('copied').textContent = record.kept ? '' : `This browser is not letting the page save, so your ${daily ? 'streak' : 'progress'} will be lost when you leave`;
  countdown(); show('result');
}
$('result-open').onclick = showResult;
$('share').onclick = async () => {
  const here = location.origin + location.pathname, g = game.practice;
  const text = g ? shareText('', game.p, { ...(game.first ?? { moves: game.moves, ms: game.ms, hints: game.hints }), fewest: game.p.moves }, 0, `${here}#${toHash(g)}`, `Slantlight practice, ${levelOf(g.level).name.toLowerCase()}`)
    : shareText(day, game.p, record.data.results[day], streaks(record.data.results, day).now, here + (day === today() ? '' : `#${day}`));
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied. Paste it anywhere'; }
  catch { $('copied').textContent = 'Copying is blocked here. Select the text below.'; $('plain').hidden = false; $('plain').value = text; $('plain').select(); }
};
$('stats-open').onclick = () => {
  $('archive').close(); record.read();
  const s = summary(record.data.results, current());
  $('take').hidden = !s.solved && !Object.keys(record.data.practice.solved).length; $('taken').textContent = ''; $('take-link').hidden = true;
  $('stats-list').innerHTML = [['Puzzles solved', s.solved], ['In the fewest moves', s.fewest], ['Without hints', s.unaided], ['Days in a row', s.now], ['Longest run of days', s.best], ['Typical time', s.median === null ? 'none yet' : clock(s.median)], ['Practice puzzles solved', Object.values(record.data.practice.solved).reduce((x, y) => x + y, 0)]].map(([t, n]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('');
  $('stats-note').textContent = s.solved ? 'A streak counts puzzles solved on their own day. Everything is kept on this device only.' : 'Solve your first puzzle and it shows up here. Everything is kept on this device only.';
  show('stats');
};
/** Everything in one link, to open on another device. The part after # is never sent to a server. */
$('take').onclick = async () => {
  const url = `${location.origin}${location.pathname}#take=${pack(record.data)}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'My Slantlight progress', url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); $('taken').textContent = 'Copied. Open the link on your other device. If nothing happens there, open it once more'; }
  catch { $('taken').textContent = 'Copying is blocked here. Select the link below and open it on your other device'; $('take-link').hidden = false; $('take-link').value = url; $('take-link').select(); }
};
/** A link with progress from another device was opened. Nothing is added without asking. */
let bag = null;
function offer(text) {
  bag = unpack(text);
  const n = bag && Object.keys(bag.results).length, run = bag && Math.max(streaks(bag.results, today()).now, streaks(bag.results, addDays(today(), 1)).now), more = bag ? Object.values(bag.solved).reduce((x, y) => x + y, 0) : 0;
  $('add-title').textContent = bag ? 'Add your progress?' : 'This link is damaged';
  $('add-text').textContent = bag ? `The link holds ${n} solved ${n === 1 ? 'puzzle' : 'puzzles'}${run > 1 ? `, ${run} days in a row` : ''}${more ? `, and ${more} from practice` : ''}. Results that are already on this device stay.` : 'A part of it is missing, so nothing can be added. Copy the whole link again on your other device.';
  $('add-yes').hidden = !bag; $('add-no').textContent = bag ? 'Not now' : 'Close';
  show('add');
}
$('add-yes').onclick = () => { record.add(bag); $('add').close(); openDay(today()); };
const STAR = '<path class="star" d="M0 -26L7.600 -9.500 25.500 -7.800 12 4 16 21.500 0 12.300 -16 21.500 -12 4 -25.500 -7.800 -7.600 -9.500z"/>';
let month = today().slice(0, 7);
function drawMonth() {
  const [y, m] = month.split('-').map(Number), first = `${month}-01`, days = new Date(Date.UTC(y, m, 0)).getUTCDate(), now = today();
  $('month').textContent = `${MONTHS[m - 1]} ${y}`;
  $('month-back').disabled = month <= FIRST_DAY.slice(0, 7); $('month-on').disabled = month >= now.slice(0, 7);
  $('days').innerHTML = DAYS.map((d) => `<b aria-hidden="true">${d.slice(0, 2)}</b>`).join('') + '<i></i>'.repeat(weekday(first)) + Array.from({ length: days }, (_, i) => {
    const d = addDays(first, i), r = record.data.results[d], begun = !r && record.game(d), out = d < FIRST_DAY || d > now;
    const state = r ? (r.moves <= r.fewest ? 'best' : 'solved') : begun ? 'begun' : '';
    return `<button type="button" data-day="${d}" class="${state}${d === day ? ' here' : ''}" ${out ? 'disabled' : ''} aria-label="${nice(d)}${out ? '' : r ? `, solved in ${r.moves} moves${r.moves <= r.fewest ? ', the fewest possible' : ''}` : begun ? ', begun' : ', not played'}">${r || begun ? `<svg viewBox="-27 -27 54 54" fill="none" aria-hidden="true">${flowerArt(weekday(d) > 4 ? 1 : 0, Boolean(r), d, false)}</svg>` : ''}<span>${i + 1}${state === 'best' ? `<svg viewBox="-28 -28 56 56" aria-hidden="true">${STAR}</svg>` : ''}</span></button>`;
  }).join('');
  focusDay(day ?? today(), false);
}
/** One Tab stop for the whole month; arrow keys go from day to day, Page Up and Page Down from month to month. */
function focusDay(d, focus = true) {
  const all = [...$('days').querySelectorAll('button:not(:disabled)')], at = all.find((b) => b.dataset.day === d) ?? all.at(-1);
  for (const b of $('days').querySelectorAll('button')) b.tabIndex = b === at ? 0 : -1;
  if (focus) at?.focus();
}
$('days').addEventListener('keydown', (e) => {
  const d = e.target.dataset.day, n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -28, PageDown: 28 }[e.key];
  if (!d || !n) return;
  e.preventDefault();
  let to = addDays(d, n);
  if (Math.abs(n) === 28) { const m = e.key === 'PageUp' ? addDays(`${month}-01`, -1) : addDays(`${month}-28`, 5); to = `${m.slice(0, 7)}-${d.slice(8)}`; if (!isDay(to)) to = addDays(`${addDays(`${m.slice(0, 7)}-28`, 5).slice(0, 7)}-01`, -1); }
  to = to < FIRST_DAY ? FIRST_DAY : to > today() ? today() : to;
  if (to.slice(0, 7) !== month) { month = to.slice(0, 7); drawMonth(); }
  focusDay(to);
});
$('month-back').onclick = () => { month = addDays(`${month}-01`, -1).slice(0, 7); drawMonth(); };
$('month-on').onclick = () => { month = addDays(`${month}-28`, 5).slice(0, 7); drawMonth(); };
$('archive-open').onclick = () => { record.read(); month = (day ?? today()).slice(0, 7); drawMonth(); show('archive'); };
$('days').onclick = (e) => { const d = e.target.closest('button')?.dataset.day; if (d) { $('archive').close(); openDay(d); } };
$('practice-open').onclick = () => {
  keep(); record.read();
  const { now, solved } = record.data.practice, open = now && !now.game?.done && !(game?.practice?.seed === now.seed);
  $('carry-on').hidden = !open; if (open) $('carry-on').textContent = `Carry on with the ${levelOf(now.level).name.toLowerCase()} one`;
  $('levels').innerHTML = LEVELS.map((l) => `<button type="button" data-level="${l.id}"><b>${l.name}</b>${solved[l.id] ? `<i class="soft">${solved[l.id]} solved</i>` : ''}<span class="soft">${l.about}</span></button>`).join('');
  for (const l of LEVELS.slice(0, 3)) prepare(l.id);
  show('practice');
};
$('carry-on').onclick = () => { $('practice').close(); openPractice(record.data.practice.now); };
$('levels').onclick = (e) => { const level = e.target.closest('button')?.dataset.level; if (level) { $('practice').close(); openPractice({ level, seed: takeNext(level) }); } };
$('replay').onclick = replay; $('more').onclick = () => $('practice-open').click();
$('again').onclick = () => { $('result').close(); if (!game.practice) { $('practice-open').click(); return; } const { level } = game.practice; openPractice({ level, seed: takeNext(level) }); };
$('today').onclick = () => openDay(today());
$('help-open').onclick = () => show('help');
$('colours-open').onclick = () => { $('help').close(); $('themes').innerHTML = THEMES.map((t) => `<label><input type="radio" name="theme" value="${t.id}" ${t.id === theme() ? 'checked' : ''}><i></i>${scene(t.id)}<span>${t.name}</span></label>`).join(''); show('colours'); };
$('themes').onchange = (e) => { setTheme(e.target.value, store); sky(); };
// These two are opened from inside another window, which is closed by then. The keyboard goes on at the button that led to it.
for (const [d, from] of [['colours', 'help-open'], ['stats', 'archive-open']]) $(d).addEventListener('close', () => { if (document.activeElement === document.body) $(from).focus({ preventScroll: true }); });
$('lessons').innerHTML = LESSONS.map((l, i) => `<button type="button" data-i="${i}">${l.title}</button>`).join('');
$('lessons').onclick = (e) => { const i = e.target.dataset.i; if (i !== undefined) { keep(); $('help').close(); const back = game?.practice, d = day ?? today(); teach([LESSONS[i]], 0, lesson?.then ?? (() => (back ? openPractice(back) : openDay(d)))); } };
$('fresh').onclick = () => openDay(today());

/** Opens what the address asks for: a day, a practice puzzle, or today. */
function openAsked() { for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const h = location.hash.slice(1), p = fromHash(h), take = /^take=([\w-]+)/.exec(h);
  if (take) { openDay(today()).then(() => offer(take[1])); return; }
  if (p) openPractice(p); else openDay(isDay(h) && h >= FIRST_DAY && h <= today() ? h : today()); }
addEventListener('hashchange', openAsked);
for (const s of document.querySelectorAll('[data-art]')) { const [t, k] = s.dataset.art.split(' '); s.innerHTML = t === 'flower' ? flowerArt(Number(k), true) : pieceArt(t, 0, Boolean(k)); }
$('help-link').href = 'https://github.com/Veteran504/slantlight';
openAsked();
if ('serviceWorker' in navigator) {
  // When a new version arrives while nothing has been played yet, show it at once.
  const had = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !lesson && !game?.moves && !document.querySelector('dialog[open]')) location.reload(); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
