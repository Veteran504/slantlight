/** Plays the real page in Microsoft Edge. Usage: node tools/playtest.js [address] [--shots folder] [--only job]
 *  Without an address it serves docs/ itself. Needs "npm install" and Edge. */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { serve } from './serve.js';
import { puzzleOf } from '../docs/js/daily.js';
import { LESSONS } from '../docs/js/lessons.js';
import { practice } from '../docs/js/generator.js';
import { fromHash } from '../docs/js/practice.js';
import { THEMES } from '../docs/js/themes.js';
import { addDays, today, weekday } from '../docs/js/dates.js';

const args = process.argv.slice(2), option = (name) => { const at = args.indexOf(name); return at >= 0 ? args.splice(at, 2)[1] : undefined; }, shots = option('--shots') ?? 'shots', only = option('--only');
fs.mkdirSync(shots, { recursive: true });
const server = args[0] ? null : await serve(), url = args[0] ?? `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'msedge' });
const problems = [], done = [];
const check = (ok, text) => { if (!ok) problems.push(text); };
/** The latest day with this weekday (0 Monday) that is open to play. */
const latest = (w) => { let d = today(); while (weekday(d) !== w) d = addDays(d, -1); return d; };

async function open(name, size, { touch = false, seen = ['mirror', 'bolted', 'half', 'moon', 'louvre'], day, options = {}, clock, results = {} } = {}) {
  const context = await browser.newContext({ viewport: size, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, ...options });
  await context.addInitScript((d) => { if (!localStorage.getItem('slantlight')) localStorage.setItem('slantlight', d); }, JSON.stringify({ seen, results }));
  const page = await context.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${name}: console ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('request', (r) => { if (new URL(r.url()).origin !== new URL(url).origin && !r.url().startsWith('data:')) problems.push(`${name}: outside request ${r.url()}`); });
  if (clock) await page.clock.install({ time: clock });
  await page.goto(url + (day ? `#${day}` : ''));
  await page.waitForSelector('.cells button');
  const cell = (c) => page.locator(`[data-cell="${c}"]`), press = (l) => (touch ? l.tap() : l.click());
  const shot = (n) => page.screenshot({ path: `${shots}/${name}-${n}.png` });
  return { name, context, page, cell, press, shot };
}
async function layout({ page, name }, label) {
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await page.waitForFunction(() => !document.getElementById('sky').getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
  const r = await page.evaluate(() => {
    const small = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('dialog:not([open])')).map((b) => [b, b.getBoundingClientRect()]).filter(([, q]) => q.width < 40 || q.height < 40).map(([b, q]) => `${b.id || b.dataset.cell || b.textContent} ${Math.round(q.width)}x${Math.round(q.height)}`);
    const g = document.querySelector('.grout').getBoundingClientRect(), c = document.querySelector('.cells').getBoundingClientRect(), off = Math.max(...['left', 'top', 'right', 'bottom'].map((k) => Math.abs(g[k] - c[k])));
    // each band of light outside must end exactly at its square's window or edge
    const b = document.querySelector('#board').getBoundingClientRect(), stray = [...document.querySelectorAll('#sky i')].filter((i) => { const q = i.getBoundingClientRect(); if (!q.width || !q.height) return false; const across = i.classList.contains('to0') || i.classList.contains('to2'); const gap = i.classList.contains('to0') ? q.left - b.right : i.classList.contains('to2') ? q.right - b.left : i.classList.contains('to1') ? q.top - b.bottom : q.bottom - b.top; const mid = across ? ((q.top + q.bottom) / 2 - c.top) / c.height : ((q.left + q.right) / 2 - c.left) / c.width, n = document.querySelectorAll('.cells [role=row]').length, k = mid * n - 0.5; return Math.abs(gap) > 1.5 || Math.abs(k - Math.round(k)) > 0.05; }).length;
    return { stray, off, over: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight - innerHeight, small };
  });
  check(!r.stray, `${name} ${label}: ${r.stray} band(s) of light beside their square`); check(r.off < 1.5, `${name} ${label}: squares are ${r.off.toFixed(1)}px off the drawing`); check(r.over <= 0, `${name} ${label}: ${r.over}px too wide`); check(r.tall <= 0, `${name} ${label}: ${r.tall}px too tall`); check(!r.small.length, `${name} ${label}: small targets ${r.small.slice(0, 4)}`);
}
/** Plays the shortest solution by pressing squares. */
async function play(t, p) {
  const { page, cell, press } = t, s = p.solutions[0];
  let first = true;
  for (const c of s.turned) await press(cell(c));
  for (const [c, x] of s.placed) {
    if (Object.values(p.tray).filter(Boolean).length > 1) await press(page.locator(`#tray [data-type=${x.type}]`));
    await press(cell(c));
    if (x.slant) await press(cell(c));
    if (first) { first = false; await page.waitForTimeout(500); await t.shot('middle'); }
  }
}
async function won(t, p, label) {
  await t.page.waitForSelector('#result[open]', { timeout: 8000 });
  const text = await t.page.textContent('#result-text');
  check(text.includes(`${p.moves} moves, the fewest`), `${t.name} ${label}: ${text}`);
}

const jobs = {
  async lessons360() {
    const t = await open('360', { width: 360, height: 640 }, { touch: true, seen: [] });
    await t.shot('lesson1'); await layout(t, 'lesson');
    await t.press(t.cell(13)); check(await t.page.locator('#lesson-next').isHidden(), '360: the first tap already solves lesson 1'); await t.press(t.cell(13)); await t.page.waitForSelector('#lesson-next:not([hidden])'); await t.press(t.page.locator('#lesson-next'));
    await t.press(t.cell(16)); await t.press(t.cell(19)); await t.page.waitForSelector('#lesson-next:not([hidden])'); await t.page.waitForTimeout(700); await t.shot('lesson2');
    for (let i = 0; i < 3 && await t.page.locator('#lesson').isVisible(); i++) await t.press(t.page.locator(await t.page.locator('#lesson-skip').isVisible() ? '#lesson-skip' : '#lesson-next'));
    const p = await puzzleOf(today()); check(await t.page.locator('#lesson').isHidden(), '360: lessons did not end');
    await t.shot('start'); await layout(t, 'board'); await play(t, p); await won(t, p, 'today'); await t.page.waitForTimeout(500); await t.shot('result'); await layout(t, 'result');
  },
  async touch390() {
    for (const w of [0, 2, 5]) {
      const d = latest(w), p = await puzzleOf(d), t = await open(`390-day${w}`, { width: 390, height: 844 }, { touch: true, day: d });
      await t.shot('start'); await layout(t, 'board'); await play(t, p); await won(t, p, d);
      await t.press(t.page.locator('#result [data-close]')); await t.shot('won');
      await t.page.reload(); await t.page.waitForSelector('.won'); check(await t.page.locator('#result-open').isVisible(), `${t.name}: result gone after reload`);
      await t.context.close();
    }
  },
  async touch768() {
    const d = latest(6), p = await puzzleOf(d), results = Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, '0')}`, { moves: i % 3 ? 5 : 8, ms: 2e5, hints: 0, fewest: 5, onTime: true }]).filter((x, i) => i % 5 && x[0] !== d)), t = await open('768', { width: 768, height: 1024 }, { touch: true, day: d, results });
    await t.shot('start'); await layout(t, 'board'); await play(t, p); await won(t, p, d); await t.press(t.page.locator('#result [data-close]'));
    for (const b of ['archive', 'stats', 'help', 'practice']) { if (b === 'stats') await t.press(t.page.locator('#archive-open')); await t.press(t.page.locator(`#${b}-open`)); await t.page.waitForTimeout(250); await t.shot(b); await layout(t, b); await t.press(t.page.locator(`#${b} [data-close]`)); }
  },
  async keyboard1440() {
    const d = latest(4), p = await puzzleOf(d), t = await open('1440', { width: 1440, height: 900 }, { day: d }), { page } = t, k = (x) => page.keyboard.press(x);
    await t.shot('start'); await layout(t, 'board');
    for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.dataset.cell !== undefined)); i++) await k('Tab');
    let pos = Number(await page.evaluate(() => document.activeElement.dataset.cell));
    const go = async (c) => { while (pos % p.w !== c % p.w) { const r = c % p.w > pos % p.w; await k(r ? 'ArrowRight' : 'ArrowLeft'); pos += r ? 1 : -1; } while (pos !== c) { const r = c > pos; await k(r ? 'ArrowDown' : 'ArrowUp'); pos += r ? p.w : -p.w; } };
    const free = Array.from({ length: p.w * p.h }, (_, c) => c).find((c) => !p.walls.includes(c) && !p.flowers.some((f) => f.cell === c) && !p.bolted.some((b) => b.cell === c));
    await go(free); await k('Space'); await k('Delete'); check(await t.cell(free).getAttribute('class') === 'free', '1440: Delete did not take back'); await k('Space'); await k('u'); check(await t.cell(free).getAttribute('class') === 'free', '1440: undo');
    await k('h'); check(await page.locator('.hint').count() === 1, '1440: no hint mark'); await t.shot('hint');
    const s = p.solutions[0], types = Object.keys(p.tray).filter((x) => p.tray[x]);
    for (const c of s.turned) { await go(c); await k('Enter'); }
    for (const [c, x] of s.placed) { await go(c); await k(String(types.indexOf(x.type) + 1)); await k('Space'); if (x.slant) await k('Space'); await t.shot('middle'); }
    await page.waitForSelector('#result[open]'); await page.waitForTimeout(300); await t.shot('result');
    await k('Escape'); await page.focus('#archive-open'); await k('Enter'); for (let i = 0; i < 6 && !(await page.evaluate(() => document.activeElement.dataset.day)); i++) await k('Tab'); const now = () => page.evaluate(() => document.activeElement.dataset.day); check(await now() === d, `1440: Tab lands on ${await now()} in Past days`); await k('ArrowLeft'); check(await now() === addDays(d, -1), '1440: arrow keys in Past days'); await k('ArrowRight'); for (let i = 0; i < 9; i++) await k('ArrowDown'); check(await now() === today(), `1440: past the last day: ${await now()}`); for (let i = 0; i < 40; i++) await k('PageUp'); check((await now()) >= '2026-12-01' && (await now()).startsWith('2026-12'), `1440: before the first day: ${await now()}`); await k('Tab'); check(await page.evaluate(() => document.activeElement.matches('[data-close]')), '1440: Tab does not leave the month'); await k('Escape'); await page.click('#result-open');
    check(/fewest possible is/.test(await page.textContent('#result-text')), '1440: extra moves were not counted'); await k('Escape'); check(!(await page.locator('#result').isVisible()), '1440: Escape does not close');
  },
  async drag() {
    const d = latest(1), p = await puzzleOf(d), t = await open('drag', { width: 1024, height: 700 }, { day: d }), { page } = t, mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const free = Array.from({ length: p.w * p.h }, (_, c) => c).filter((c) => !p.walls.includes(c) && !p.flowers.some((f) => f.cell === c) && !p.bolted.some((b) => b.cell === c));
    const pull = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(60); };
    await pull(await mid(page.locator('.slot')), await mid(t.cell(free[0]))); check(await t.cell(free[0]).getAttribute('class') === 'mine', 'drag: from tray'); await t.shot('one');
    await pull(await mid(t.cell(free[0])), await mid(t.cell(free[3]))); check(await t.cell(free[3]).getAttribute('class') === 'mine' && await t.cell(free[0]).getAttribute('class') === 'free', 'drag: between squares');
    await pull(await mid(t.cell(free[3])), [1000, 690]); check(await t.cell(free[3]).getAttribute('class') === 'free', 'drag: off the board'); check(await page.textContent('#moves') === '1 move', `drag: ${await page.textContent('#moves')}`);
  },
  async offline() {
    const t = await open('offline', { width: 390, height: 700 }, { touch: true }), p = await puzzleOf(today());
    await t.page.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
    await t.context.setOffline(true); await t.page.reload(); await t.page.waitForSelector('.cells button'); await play(t, p); await won(t, p, 'offline');
    check(await t.page.evaluate(() => document.fonts.check('16px Ysabeau')), 'offline: font missing');
    await t.press(t.page.locator('#result [data-close]')); await t.press(t.page.locator('#practice-open')); await t.press(t.page.locator('[data-level=expert]')); await t.page.waitForFunction(() => location.hash.startsWith('#practice-expert')); const a = fromHash(new URL(t.page.url()).hash.slice(1)), q = practice(a.level, a.seed); await play(t, q); await won(t, q, 'offline practice');
  },
  /** Two tabs with the same puzzle: the newer game wins, whichever tab is closed last. */
  async tabs() {
    const t = await open('tabs', { width: 1000, height: 800 }), d = today(), p = await puzzleOf(d), [[c0], [c1]] = p.solutions[0].placed, moves = (x) => x.textContent('#moves');
    await t.press(t.cell(c0));
    const b = await t.context.newPage(); await b.goto(url); await b.waitForSelector('.cells .mine'); check((await moves(b)) === '1 move', `tabs: the second tab starts with ${await moves(b)}`);
    await b.click(`[data-cell="${c1}"]`); await t.page.waitForFunction(() => document.getElementById('moves').textContent === '2 moves', null, { timeout: 5000 }).catch(() => problems.push('tabs: the first tab does not follow'));
    await t.page.close(); await b.reload(); await b.waitForSelector('.cells .mine'); check((await moves(b)) === '2 moves', `tabs: ${await moves(b)} after the first tab was closed`);
    const c = await t.context.newPage(); await c.goto(url); await c.waitForSelector('.cells .mine'); await b.click('#reset'); await play({ ...t, page: b, cell: (x) => b.locator(`[data-cell="${x}"]`), shot: () => {} }, p); await b.waitForSelector('#result[open]');
    await c.waitForSelector('#result-open:not([hidden])', { timeout: 5000 }).catch(() => problems.push('tabs: solved in one tab, still open in the other')); await c.click('#archive-open'); check((await c.getAttribute(`[data-day="${d}"]`, 'aria-label')).includes('solved'), 'tabs: Past days does not know');
    await t.context.close();
  },
  /** Storage that stops working in the middle of a game, a piece dragged away and back, and practice in two tabs. */
  async odd() {
    const d = today(), p = await puzzleOf(d), t = await open('odd', { width: 1000, height: 800 }), [c0] = p.solutions[0].placed[0], moves = () => t.page.textContent('#moves'), at = async (c) => { const b = await t.cell(c).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await t.press(t.cell(c0)); const other = p.solutions[0].placed[1][0]; await t.press(t.cell(other)); const before = await moves(), [x, y] = await at(c0);
    await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + 150, y + 40, { steps: 5 }); await t.page.mouse.move(x, y, { steps: 5 }); await t.page.mouse.up(); check((await moves()) === before, `odd: dragging away and back costs a move (${before}, ${await moves()})`);
    await t.page.goto(`${url}#practice-easy-aaaaa`); await t.page.waitForFunction(() => /Open/.test(document.getElementById('say').textContent)); await t.page.locator('.cells .free').first().click(); const b = await t.context.newPage(); await b.goto(`${url}#practice-easy-bbbbb`); await b.waitForFunction(() => /Open/.test(document.getElementById('say').textContent)); await b.locator('.cells .free').first().click(); await t.page.reload(); await t.page.waitForSelector('.cells .mine', { timeout: 5000 }).catch(() => problems.push('odd: a practice board is lost to another tab')); await b.close();
    await t.page.goto(url); await t.page.waitForFunction(() => !location.hash.length && document.querySelector('.cells button')); await t.page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; }); await t.press(t.page.locator('#reset')); await play(t, p); await t.page.waitForSelector('#result[open]');
    await t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await t.page.waitForTimeout(200); check(await t.page.locator('#result-open').isVisible(), 'odd: with full storage a solved board is taken back');
    await t.context.close();
  },
  /** Solved after a flight west, when the clock says it is yesterday again. */
  async west() {
    const r = { moves: 4, ms: 9000, hints: 0, fewest: 4, onTime: true }, t = await open('west', { width: 390, height: 844 }, { clock: new Date(2026, 11, 25, 0, 30), results: { '2026-12-23': r, '2026-12-24': r } }), p = await puzzleOf('2026-12-25');
    await t.press(t.cell(p.solutions[0].placed[0][0])); await t.press(t.page.locator('#undo')); await t.page.clock.setSystemTime(new Date(2026, 11, 24, 21, 0)); await t.page.clock.runFor(2000); check(await t.page.locator('#fresh').isHidden(), 'west: offers yesterday as the new puzzle');
    await play(t, p); await t.page.clock.runFor(4000); await t.page.waitForSelector('#result[open]'); check((await t.page.textContent('#result-more')).includes('3 days in a row'), `west: ${await t.page.textContent('#result-more')}`);
    await t.context.close();
  },
  /** The link that takes results to another device. */
  async take() {
    const day = addDays(today(), -1), r = { moves: 9, ms: 61000, hints: 1, fewest: 8, onTime: true }, a = await open('take', { width: 390, height: 844 }, { results: { [day]: r, [addDays(day, -1)]: r }, options: { permissions: url.startsWith('https') || url.includes('localhost') ? ['clipboard-read', 'clipboard-write'] : [] } });
    await a.press(a.page.locator('#archive-open')); await a.press(a.page.locator('#stats-open')); await layout(a, 'stats'); await a.press(a.page.locator('#take')); await a.page.waitForFunction(() => document.getElementById('taken').textContent.startsWith('Copied')); await a.shot('stats');
    const link = await a.page.evaluate(() => navigator.clipboard.readText()), b = await open('take', { width: 390, height: 844 }, { seen: [] });
    check(link.startsWith(`${url}#take=`), `take: ${link}`);
    await b.page.goto(link.slice(0, -3)); await b.page.reload(); await b.page.waitForSelector('#add[open]'); check((await b.page.textContent('#add-title')).includes('damaged'), 'take: a cut link is accepted'); await b.press(b.page.locator('#add-no'));
    await b.page.goto(link); await b.page.waitForSelector('#add[open]'); check((await b.page.textContent('#add-text')).includes('2 solved puzzles, 2 days in a row'), `take: ${await b.page.textContent('#add-text')}`); await b.shot('add'); await b.press(b.page.locator('#add-yes'));
    await b.page.waitForFunction(() => !location.hash); await b.press(b.page.locator('#archive-open')); check((await b.page.getAttribute(`[data-day="${day}"]`, 'aria-label')).includes('9 moves'), 'take: the result did not arrive');
    await b.press(b.page.locator('#archive [data-close]'));
    // today was solved over there: playing it here is for fun, and the result says so
    const p = await puzzleOf(today()), both = { [day]: r, [today()]: { moves: 5 + p.moves, ms: 61000, hints: 0, fewest: p.moves, onTime: true } }; await a.page.evaluate((x) => localStorage.setItem('slantlight', JSON.stringify({ seen: ['mirror', 'bolted', 'half', 'moon'], results: x })), both); await a.page.reload();
    await a.press(a.page.locator('#archive-open')); await a.press(a.page.locator('#stats-open')); await a.press(a.page.locator('#take')); await a.page.waitForFunction(() => document.getElementById('taken').textContent.startsWith('Copied'));
    await b.page.goto(await a.page.evaluate(() => navigator.clipboard.readText())); await b.page.waitForSelector('#add[open]'); await b.press(b.page.locator('#add-yes')); await b.page.waitForFunction(() => !location.hash); await play(b, p); await b.page.waitForSelector('#result[open]');
    check((await b.page.textContent('#result-text')).startsWith(`${p.moves} moves`) && (await b.page.textContent('#result-more')).includes(`Your first result, ${5 + p.moves} moves`), `take: played again: ${await b.page.textContent('#result-text')} ${await b.page.textContent('#result-more')}`);
    await b.page.reload(); await b.page.waitForSelector('#result-open:not([hidden])', { timeout: 5000 }).catch(() => problems.push('take: a day solved again is empty after a reload')); await b.press(b.page.locator('#result-open'));
    // a link over an open result
    await b.page.evaluate((h) => { location.hash = h; }, new URL(link).hash); await b.page.waitForSelector('#add[open]'); check(!(await b.page.locator('#result').isVisible()), 'take: the old result stays on top'); await b.press(b.page.locator('#add-no'));
    await a.context.close(); await b.context.close();
  },
  async midnight() {
    const eve = new Date(2026, 11, 24, 23, 59, 30), t = await open('midnight', { width: 390, height: 844 }, { touch: true, clock: eve, results: { '2026-12-23': { moves: 4, ms: 9000, hints: 0, fewest: 4, onTime: true } } });
    const p = await puzzleOf('2026-12-24'); await play(t, p); check(await t.page.locator('#fresh').isHidden(), 'midnight: too early');
    await t.page.clock.runFor(3000); await t.page.waitForSelector('#result[open]'); check((await t.page.textContent('#result-more')).includes('2 days in a row'), 'midnight: streak'); await t.press(t.page.locator('#result [data-close]'));
    await t.page.clock.runFor(40000); check(await t.page.locator('#fresh').isVisible(), 'midnight: no button for the new puzzle'); await t.press(t.page.locator('#fresh'));
    await t.page.clock.runFor(500); check((await t.page.textContent('#date')).includes('25 December'), `midnight: ${await t.page.textContent('#date')}`);
  },
  /** Solves every lesson as a new player on a Sunday, then looks at the real puzzle. */
  async newcomer() {
    const d = latest(6), t = await open('newcomer', { width: 390, height: 844 }, { touch: true, seen: [], day: d }), { page } = t;
    for (const l of LESSONS.slice(0, 4)) {
      await page.waitForFunction((x) => document.getElementById('lesson-title').textContent === x, l.title);
      await play(t, l.p); await page.waitForSelector('#lesson-next:not([hidden])'); await page.waitForTimeout(80); await layout(t, `lesson ${l.id} solved`); await t.press(page.locator('#lesson-next'));
    }
    await page.waitForSelector('#lesson', { state: 'hidden' });
    const clear = async (when) => check(await page.textContent('#moves') === '0 moves' && await page.locator('.cells .mine').count() === 0, `newcomer: board not empty ${when}: ${await page.textContent('#moves')}`);
    await clear('after the lessons'); await page.reload(); await page.waitForSelector('.cells button'); await clear('after reload');
    // a lesson in the middle of a game leaves the game alone
    const p = await puzzleOf(d), c = p.solutions[0].placed[0][0];
    await t.press(t.cell(c)); await t.press(page.locator('#help-open')); await t.press(page.locator('#lessons button').first()); await play(t, LESSONS[0].p); await page.waitForSelector('#lesson-next:not([hidden])'); await t.press(page.locator('#lesson-next'));
    await page.waitForSelector('#lesson', { state: 'hidden' }); check(await t.cell(c).getAttribute('class') === 'mine' && await page.textContent('#moves') === '1 move', 'newcomer: a lesson changed the game');
    // hints before the first move are remembered
    await page.evaluate(() => localStorage.clear()); await page.evaluate(() => localStorage.setItem('slantlight', '{"seen":["mirror","bolted","half","moon"]}')); await page.reload(); await page.waitForSelector('.cells button');
    await t.press(page.locator('#hint')); await page.reload(); await page.waitForSelector('.cells button'); check(await page.evaluate((x) => JSON.parse(localStorage.getItem('slantlight')).games[x]?.hints, d) === 1, 'newcomer: hint not saved');
  },
  /** A finger that slides a little inside a square still taps; a click on a dialog's own edge doesn't close it. */
  async slide() {
    const d = latest(1), p = await puzzleOf(d), t = await open('slide', { width: 360, height: 700 }, { touch: true, day: d }), { page } = t;
    const c = Array.from({ length: p.w * p.h }, (_, i) => i).find((i) => !p.walls.includes(i) && !p.flowers.some((f) => f.cell === i) && !p.bolted.some((b) => b.cell === i));
    await t.press(t.cell(c)); const before = await t.cell(c).getAttribute('aria-label'), b = await t.cell(c).boundingBox(), cdp = await t.context.newCDPSession(page), at = (x) => [{ x: b.x + x, y: b.y + b.height / 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(12) });
    for (const x of [16, 20, 25]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(80);
    await t.cell(c).evaluate((b) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))); // the browser's own click, arriving late
    const after = await t.cell(c).getAttribute('aria-label'); check(await t.cell(c).getAttribute('class') === 'mine' && after !== before, `slide: ${after}`);
    await t.press(page.locator('#archive-open')); await t.press(page.locator('#stats-open')); const q = await page.locator('#stats').boundingBox(); await page.touchscreen.tap(q.x + 6, q.y + q.height / 2); check(await page.locator('#stats').isVisible(), 'slide: dialog closed from inside'); await page.touchscreen.tap(q.x + 20, q.y - 30); check(!(await page.locator('#stats').isVisible()), 'slide: dialog did not close from outside');
  },
  /** axe-core looks for accessibility faults on every screen. */
  async access() {
    const t = await open('access', { width: 390, height: 844 }, { day: latest(6), seen: [], options: { bypassCSP: true } }), { page } = t, axe = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
    const look = async (n) => { await page.waitForTimeout(350); await page.evaluate(axe); for (const v of await page.evaluate(async () => (await window.axe.run()).violations.map((x) => `${x.id} at ${x.nodes[0].target}`))) problems.push(`access ${n}: ${v}`); };
    await look('lesson'); await page.click('#lesson-skip'); await look('board'); await play(t, await puzzleOf(latest(6))); await page.waitForSelector('#result[open]'); await look('result'); await page.click('#result [data-close]');
    for (const d of ['archive', 'stats', 'help', 'practice']) { if (d === 'stats') await page.click('#archive-open'); await page.click(`#${d}-open`); await look(d); await page.click(`#${d} [data-close]`); }
    await page.evaluate(() => { location.hash = 'take=AQ'; }); await page.waitForSelector('#add[open]'); await look('damaged link');
  },
  /** Colours: chosen by keyboard, kept, there before the first paint, the same in every tab, and readable by day and at dusk. */
  async themes() {
    const t = await open('themes', { width: 360, height: 640 }, { options: { bypassCSP: true } }), { page } = t, now = (p) => p.evaluate(() => document.documentElement.dataset.theme), axe = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
    const b = await t.context.newPage(); await b.goto(url); await b.waitForSelector('.cells button'); check((await now(page)) === 'glasshouse', 'themes: the usual look is not the first');
    await page.click('#help-open'); await page.click('#colours-open'); await page.locator('#themes :checked').focus(); await page.keyboard.press('ArrowDown'); check((await now(page)) === 'tiles', 'themes: arrow keys do not choose');
    check(await page.evaluate(() => { const e = document.getElementById('colours'); return e.scrollWidth <= e.clientWidth; }), 'themes: too wide'); await b.waitForFunction(() => document.documentElement.dataset.theme === 'tiles', null, { timeout: 4000 }).catch(() => problems.push('themes: another tab does not follow'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(50); check(await page.evaluate(() => document.activeElement.id) === 'help-open', 'themes: the keyboard loses its place'); check(await page.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#e3e6e4', 'themes: the colour around the page did not change'); await b.close();
    const early = await t.context.newPage(); await early.route('**/app.js*', (r) => r.abort()); await early.goto(url); check((await now(early)) === 'tiles', 'themes: the usual colours flash first'); await early.close(); await t.context.close();
    await Promise.all(THEMES.flatMap(({ id }) => [latest(3), latest(6)].map(async (day) => {
      const x = await open(`themes ${id}`, { width: 390, height: 844 }, { day, options: { bypassCSP: true } }); await x.page.evaluate((v) => localStorage.setItem('slantlight theme', v), id); await x.page.reload(); await x.page.waitForSelector('.cells button'); await x.page.evaluate(axe);
      const look = async (n) => { await x.page.waitForTimeout(400); for (const v of await x.page.evaluate(async () => (await window.axe.run()).violations.map((q) => `${q.id} at ${q.nodes[0].target}`))) problems.push(`themes ${id}, ${day === latest(6) ? 'dusk' : 'day'}, ${n}: ${v}`); };
      await x.press(x.cell((await puzzleOf(day)).solutions[0].placed[0][0])); await look('board'); await x.page.click('#help-open'); await look('help'); await x.page.click('#colours-open'); await look('colours'); await x.context.close();
    })));
  },
  /** Reading aloud, keyboard focus, a wrong start in a lesson, large text, and a dark device before the puzzles have loaded. */
  async care() {
    const d = latest(4), t = await open('care', { width: 390, height: 844 }, { day: d }), { page } = t, k = (x) => page.keyboard.press(x);
    await page.click('#hint'); check(/Row \d, column \d/.test(await page.textContent('#say')), 'care: a hint does not say where');
    await page.locator('#tray .slot').first().focus(); await k('2'); check(await page.evaluate(() => Boolean(document.activeElement.closest('.slot'))), 'care: focus lost in the tray');
    const p = await puzzleOf(d); await t.cell(p.solutions[0].placed[0][0]).click(); await page.focus('#undo'); await k('Enter'); check(await page.evaluate(() => document.activeElement.dataset.cell !== undefined), 'care: focus lost after the last undo');
    await page.addStyleTag({ content: 'html{font-size:200%!important}' }); await page.waitForTimeout(100); check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'care: too wide with large text'); await t.shot('large');
    const n = await open('care-new', { width: 360, height: 640 }, { touch: true, seen: [] }); await n.press(n.cell(11)); await n.press(n.cell(13)); check(await n.page.locator('#back').isVisible(), 'care: no way back in a lesson'); await n.press(n.page.locator('#back')); await n.press(n.cell(13)); await n.press(n.cell(13)); await n.page.waitForSelector('#lesson-next:not([hidden])'); await layout(n, 'lesson after a wrong start');
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', serviceWorkers: 'block' }), q = await c.newPage(); await q.route('**/puzzles.js', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); }); await q.goto(url, { waitUntil: 'commit' }); await q.waitForSelector('h1'); await q.waitForTimeout(300);
    check(await q.evaluate(() => getComputedStyle(document.documentElement).backgroundColor) === 'rgb(43, 65, 73)', 'care: a dark device first gets a bright page');
  },
  /** All four practice levels through the page, the next puzzle, a reload in the middle, a shared address, and the way back. */
  async practice() {
    const t = await open('practice', { width: 390, height: 844 }, { touch: true, seen: ['mirror', 'bolted', 'half', 'moon'] }), { page } = t, now = async (level) => { await page.waitForFunction((l) => location.hash.startsWith(`#practice-${l}`) && /Open|open/.test(document.getElementById('say').textContent), level); return fromHash(new URL(page.url()).hash.slice(1)); };
    await play(t, { ...(await puzzleOf(today())), solutions: [{ placed: (await puzzleOf(today())).solutions[0].placed.slice(0, 1), turned: [] }] });
    let first = true;
    for (const level of ['easy', 'medium', 'hard', 'expert']) {
      await t.press(page.locator('#practice-open')); await t.press(page.locator(`[data-level=${level}]`));
      if (level === 'medium') { await page.waitForSelector('#lesson:not([hidden])'); check((await page.textContent('#lesson-title')).includes('louvre'), 'practice: no louvre lesson'); await t.shot('lesson'); await play(t, LESSONS[4].p); await page.waitForSelector('#lesson-next:not([hidden])'); await t.press(page.locator('#lesson-next')); await page.waitForSelector('#lesson', { state: 'hidden' }); }
      const a = await now(level), p = practice(a.level, a.seed); check(a.level === level, `practice: wrong level ${a.level}`); await t.shot(level); await layout(t, level);
      if (level === 'hard') { const c = p.solutions[0].placed[0][0]; await t.press(t.cell(c)); await page.reload(); await page.waitForSelector('.cells .mine'); check(await page.textContent('#moves') === '1 move', 'practice: lost by a reload'); await t.press(t.cell(c)); await t.press(page.locator('#back')); await play(t, p); await page.waitForSelector('#result[open]'); }
      else { await play(t, p); await won(t, p, level); }
      check(await page.locator('#again').isVisible() && !(await page.locator('#next').isVisible()), 'practice: result buttons');
      if (first) { first = false; await page.waitForTimeout(400); await t.shot('result'); await t.press(page.locator('#again')); await page.waitForSelector('#result', { state: 'hidden' }); await page.waitForFunction((h) => !location.hash.endsWith(h), a.seed); const b = await now(level); check(b.level === level && b.seed !== a.seed, 'practice: next puzzle'); await play(t, practice(b.level, b.seed)); await page.waitForSelector('#result[open]'); }
      await t.press(page.locator('#result [data-close]'));
    }
    const address = page.url(), data = await page.evaluate(() => JSON.parse(localStorage.getItem('slantlight'))); check(JSON.stringify(data.practice.solved) === '{"easy":2,"medium":1,"hard":1,"expert":1}', `practice: counted ${JSON.stringify(data.practice.solved)}`); check(!Object.keys(data.results).length, 'practice: touched the daily results');
    await t.press(page.locator('#today')); await page.waitForFunction(() => /^Puzzle/.test(document.getElementById('number').textContent) && !document.getElementById('number').hidden); check(await page.locator('.cells .mine').count() === 1, 'practice: the daily game was lost'); check(new URL(page.url()).hash === '', 'practice: address stays');
    const friend = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await friend.addInitScript(() => localStorage.setItem('slantlight', '{"seen":["mirror","bolted","half","moon","louvre"]}')); const q = await friend.newPage(); await q.goto(address); await q.waitForFunction(() => /^Practice, expert/.test(document.getElementById('date').textContent)); const f = fromHash(new URL(address).hash.slice(1)); check(await q.locator('.cells .free').count() + practice(f.level, f.seed).bolted.length + await q.locator('.cells .shut').count() === 49, 'practice: a shared address shows another puzzle'); await q.screenshot({ path: `${shots}/practice-friend.png` });
  },
  /** The awkward moments of practice: a slow device, no connection, two tabs, lessons in between, the keyboard. */
  async awkward() {
    const seen = ['mirror', 'bolted', 'half', 'moon', 'louvre'], c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await c.addInitScript((d) => { if (!localStorage.getItem('slantlight')) localStorage.setItem('slantlight', d); }, JSON.stringify({ seen }));
    const errors = (p, n) => p.on('pageerror', (e) => problems.push(`awkward ${n}: ${e.message}`)), slow = async (p, until) => p.route('**/maker.js', async (r) => { await (until ?? new Promise((ok) => setTimeout(ok, 2500))); await r.continue(); });
    let ready; const played = new Promise((ok) => { ready = ok; });
    // a slow device: finish the daily while the practice puzzle is being made
    const p = await c.newPage(); errors(p, 'slow'); await slow(p, played); await p.goto(url); await p.waitForSelector('.cells button'); const t = { name: 'awkward', page: p, cell: (x) => p.locator(`[data-cell="${x}"]`), press: (l) => l.click(), shot: async () => {} }, daily = await puzzleOf(today());
    await p.click('#practice-open'); await p.click('[data-level=easy]'); await play(t, daily); ready(); await p.waitForFunction(() => location.hash.startsWith('#practice'), null, { timeout: 9000 }); await p.waitForTimeout(1800);
    check(!(await p.locator('#result').isVisible()), 'awkward: a result over an unsolved practice puzzle'); check(await p.textContent('#moves') === '0 moves', 'awkward: moves carried over'); check(await p.evaluate((d) => Boolean(JSON.parse(localStorage.getItem('slantlight')).results[d]), today()), 'awkward: the daily result was lost');
    // a link that is still loading: every key and button must be harmless
    const l = await c.newPage(); errors(l, 'loading'); await slow(l); await l.goto(`${url}#practice-hard-zz9`); await l.waitForTimeout(500); for (const k of ['h', 'u', '1', 'r']) await l.keyboard.press(k); await l.click('#practice-open'); check(await l.locator('#practice').isVisible(), 'awkward: menu while loading'); await l.click('#practice [data-close]'); await l.waitForFunction(() => /Open/.test(document.getElementById('say').textContent), null, { timeout: 9000 });
    // two lessons in a row lead back to the practice puzzle, and the keyboard goes on at the board
    for (const i of [0, 1]) { await l.click('#help-open'); await l.click(`#lessons [data-i="${i}"]`); } await l.click('#lesson-skip'); await l.waitForFunction(() => location.hash === '#practice-hard-zz9' && document.getElementById('lesson').hidden, null, { timeout: 5000 });
    await l.focus('#today'); await l.keyboard.press('Enter'); await l.waitForFunction(() => location.hash === ''); await l.waitForTimeout(100); check(await l.evaluate(() => document.activeElement.dataset.cell !== undefined), 'awkward: keyboard focus lost');
    // no connection, then a connection
    const o = await c.newPage(); errors(o, 'offline'); await o.goto(url); await o.waitForSelector('.cells button'); await c.setOffline(true); await o.click('#practice-open'); await o.click('[data-level=medium]'); await o.waitForFunction(() => /could not be made/.test(document.getElementById('say').textContent) || location.hash.startsWith('#practice'), null, { timeout: 8000 }); await c.setOffline(false); await o.click('#practice-open'); await o.click('[data-level=medium]'); await o.waitForFunction(() => location.hash.startsWith('#practice-medium'), null, { timeout: 8000 });
    await o.setViewportSize({ width: 320, height: 640 }); await o.addStyleTag({ content: 'html{font-size:200%!important}' }); for (const d of ['practice', 'help', 'archive']) { await o.click(`#${d}-open`); check(await o.evaluate((x) => { const e = document.getElementById(x); return e.scrollWidth <= e.clientWidth; }, d), `awkward: ${d} too wide with large text`); await o.keyboard.press('Escape'); }
  },
  /** What a newcomer runs into: help, taps on things that can't be moved, what comes after the puzzle, playing again, past days, lessons on a small phone. */
  async stranger() {
    const d = latest(5), p = await puzzleOf(d), t = await open('stranger', { width: 390, height: 844 }, { touch: true, day: d, results: Object.fromEntries([1, 2].map((n) => [addDays(today(), -n), { moves: 5, ms: 9000, hints: 0, fewest: 5, onTime: true }]).filter(([x]) => x !== d)) }), { page } = t, say = () => page.textContent('#say');
    for (const x of ['help', 'practice', 'archive']) { await t.press(page.locator(`#${x}-open`)); await page.waitForTimeout(350); check(await page.evaluate((i) => document.getElementById(i).scrollTop, x) === 0, `stranger: ${x} opens scrolled down`); await t.press(page.locator(`#${x} [data-close]`)); }
    await t.press(t.cell(p.walls[0])); check(/Planters stop/.test(await say()), 'stranger: planter says nothing'); const moon = p.flowers.find((f) => f.light); await t.press(t.cell(moon.cell)); check(/opens for moonlight/.test(await say()), `stranger: moon flower says "${await say()}"`);
    check(await page.locator('#today').isVisible(), 'stranger: a past day has no way back');
    await t.press(page.locator('#today')); await page.waitForFunction(() => location.hash === ''); const q = await puzzleOf(today()), s = q.solutions[0], c = s.placed[0][0];
    await t.press(t.cell(c)); await t.press(page.locator('#reset')); check(/Cleared\. Your move still counts/.test(await say()), 'stranger: clear'); await play(t, q); await page.waitForSelector('#result[open]'); check(/in a row/.test(await page.textContent('#result-more')), 'stranger: no streak on the result'); await t.shot('result');
    const first = await page.textContent('#result-text'); await t.press(page.locator('#result [data-close]')); await t.shot('after'); await layout(t, 'after');
    await t.press(page.locator('#replay')); await page.waitForTimeout(150); check(await page.textContent('#moves') === '0 moves' && await page.locator('.cells .mine').count() === 0, 'stranger: play again is not a fresh board'); await play(t, q); await page.waitForSelector('#result[open]'); check(/first result, \d+ moves, is the one that is kept/.test(await page.textContent('#result-more')), 'stranger: replay says nothing of the first result');
    const kept = await page.evaluate((x) => JSON.parse(localStorage.getItem('slantlight')).results[x], today()); check(kept.moves === q.moves + 1 && first.startsWith(`${kept.moves} moves`), `stranger: first result changed to ${kept.moves}`); await t.press(page.locator('#again')); check(await page.locator('#practice').isVisible(), 'stranger: nothing leads on'); await t.press(page.locator('#practice [data-close]'));
    // open something the moment it is solved: the result must not pop up over it; an old day that counted must not say it didn't
    await t.press(page.locator('#replay')); await play(t, q); await page.waitForSelector('#after:not([hidden])'); await t.press(page.locator('#more')); await page.waitForTimeout(2500); check(await page.locator('#practice').isVisible() && !(await page.locator('#result').isVisible()), 'stranger: the result covers what was opened'); await t.press(page.locator('#practice [data-close]'));
    await page.evaluate((x) => { const r = JSON.parse(localStorage.getItem('slantlight')); r.results[x.d] = { moves: 5, ms: 1, hints: 0, fewest: 5, onTime: true }; localStorage.setItem('slantlight', JSON.stringify(r)); }, { d }); await page.goto(`${url}#${d}`); await page.reload(); await page.waitForSelector('.cells button'); await play(t, p); await page.waitForSelector('#result[open]'); check(!/don't count/.test(await page.textContent('#result-more')), 'stranger: an old day that counted says it did not');
    // thinking time survives a reload
    await page.goto(`${url}#practice-easy-abc`); await page.reload(); await page.waitForFunction(() => /Open/.test(document.getElementById('say').textContent)); await page.waitForTimeout(2200); await page.reload(); await page.waitForFunction(() => /Open/.test(document.getElementById('say').textContent)); const e = practice('easy', 'abc'); await play(t, e); await page.waitForSelector('#result[open]'); check(!/^0:0[01],/.test(await page.textContent('#result-more')), `stranger: thinking time lost: ${await page.textContent('#result-more')}`);
    const l = await open('stranger-lessons', { width: 360, height: 640 }, { touch: true, seen: [], day: latest(6) }); for (const x of LESSONS.slice(0, 4)) { await l.page.waitForFunction((y) => document.getElementById('lesson-title').textContent === y, x.title); await layout(l, `lesson ${x.id}`); const top = await l.page.evaluate(() => document.getElementById('board').getBoundingClientRect().top); await play(l, x.p); await l.page.waitForSelector('#lesson-next:not([hidden])'); await l.page.waitForTimeout(80); check(Math.abs(top - await l.page.evaluate(() => document.getElementById('board').getBoundingClientRect().top)) < 2, `stranger: the board jumps after lesson ${x.id}`); if (x.id === 'moon') await l.shot('moon'); await l.press(l.page.locator('#lesson-next')); }
  },
  async calm() {
    const d = latest(5), p = await puzzleOf(d), t = await open('calm', { width: 844, height: 390 }, { touch: true, day: d, options: { reducedMotion: 'reduce' } }); await t.shot('start'); await layout(t, 'landscape'); await t.page.setViewportSize({ width: 932, height: 370 }); await t.page.waitForTimeout(100); await layout(t, 'large phone, landscape'); await t.shot('wide'); await play(t, p); await won(t, p, d);
  },
};
try {
  await Promise.all(Object.entries(jobs).filter(([n]) => !only || n === only).map(async ([n, f]) => { try { await f(); done.push(n); } catch (e) { problems.push(`${n} stopped: ${e.message.split('\n').slice(0, only ? 12 : 3).join(' ')}`); } }));
} finally { await browser.close(); server?.close(); }
console.log(`played: ${done.join(', ')}`);
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'no problems');
process.exitCode = problems.length ? 1 : 0;
