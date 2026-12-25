/** Presses, types and drags at random in the real page and checks the game's rules after every step.
 *  Usage: node tools/monkey.js [seconds] [seed]. Needs "npm install" and Microsoft Edge. */
import { chromium } from 'playwright-core';
import { serve } from './serve.js';
import { puzzleOf } from '../docs/js/daily.js';
import { today } from '../docs/js/dates.js';
import { practice } from '../docs/js/generator.js';
import { fromHash } from '../docs/js/practice.js';

const seconds = Number(process.argv[2] ?? 45), seed = Number(process.argv[3] ?? Date.now() % 1e6);
const server = await serve(), url = `http://localhost:${server.address().port}/`, browser = await chromium.launch({ channel: 'msedge' });
const bad = new Set(); let actions = 0, solved = 0;
await Promise.all([[360, 640], [768, 1024], [1280, 800]].map(async ([width, height], n) => {
  let s = seed + n * 7919 + 1; const rnd = (m) => (s = (s * 48271) % 2147483647) % m;
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage(), log = [];
  const wrong = (text) => bad.add(`${text} [${width} wide, after: ${log.slice(-6).join(' > ')}]`);
  page.on('pageerror', (e) => wrong(`error: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') wrong(`console: ${m.text()}`); });
  await page.goto(url); await page.waitForSelector('.cells button');
  const first = {}, end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    actions++;
    try {
      const r = rnd(25);
      if (r === 24) { // solve what is on the board, sometimes with a detour
        if (await page.locator('dialog[open], #lesson:visible').count() || await page.locator('#hint').isDisabled()) continue;
        log.push('solve'); const h = new URL(page.url()).hash.slice(1), g = fromHash(h), p = g ? practice(g.level, g.seed) : await puzzleOf(h || today()), a = p.solutions[rnd(p.solutions.length)];
        await page.keyboard.press('r'); for (const c of await page.evaluate(() => [...document.querySelectorAll('.cells .bolt')].map((b) => Number(b.dataset.cell)))) { const b = p.bolted.find((x) => x.cell === c), now = await page.locator(`[data-cell="${c}"]`).getAttribute('aria-label'), is = b.type === 'louvre' ? (/up and down/.test(now) ? 1 : 0) : /leaning left/.test(now) ? 1 : 0; if (is !== (a.turned.includes(c) ? 1 - b.slant : b.slant)) await page.click(`[data-cell="${c}"]`, { timeout: 400 }); }
        for (const [c, x] of a.placed) { await page.click(`#tray [data-type=${x.type}]`, { timeout: 400 }); await page.click(`[data-cell="${c}"]`, { timeout: 400 }); if (x.slant) await page.click(`[data-cell="${c}"]`, { timeout: 400 }); }
        // a practice puzzle that was asked for before may have arrived in the meantime
        if (new URL(page.url()).hash.slice(1) !== h) continue;
        if (await page.locator('#hint').isVisible()) wrong(`the solution did not solve ${h || 'today'}`); else solved++; if (rnd(2)) await page.waitForTimeout(1800); continue;
      }
      if (r < 9) { const c = page.locator('.cells button'), i = rnd(await c.count()); log.push(`square ${i}`); await c.nth(i).click({ timeout: 250 }); }
      else if (r < 16) { const b = page.locator('button:visible:not(.cells button)'), i = rnd(await b.count()), id = await b.nth(i).evaluate((x) => x.id || x.dataset.level || x.dataset.day || x.dataset.type || x.textContent.slice(0, 12)); if (id === 'share') continue; log.push(id); await b.nth(i).click({ timeout: 250 }); }
      else if (r < 20) { const k = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'Space', 'Delete', 'u', 'r', 'h', '1', '2', 'Tab', 'Escape', 'Enter', 'PageUp'][rnd(14)]; log.push(k); await page.keyboard.press(k); }
      else if (r < 23) { const q = await page.locator('#board').boundingBox(); log.push('drag'); await page.mouse.move(q.x + rnd(q.width | 0), q.y + rnd(q.height | 0)); await page.mouse.down(); await page.mouse.move(q.x + rnd(q.width | 0), q.y + rnd((q.height + 60) | 0), { steps: 3 }); await page.mouse.up(); }
      else if (rnd(3) === 0) { log.push('reload'); await page.reload(); await page.waitForSelector('.cells button'); }
      else { log.push('back'); await page.evaluate(() => { location.hash = ['', '#2026-12-05', '#2026-12-02', '#practice-hard-abc', '#practice-expert-zz9', '#nonsense'][Math.floor(Math.random() * 6)]; }); await page.waitForTimeout(60); }
    } catch (e) { if (!/Timeout|detached|navigat|context was destroyed/i.test(e.message)) wrong(`${log.at(-1)}: ${e.message.split('\n')[0]}`); continue; }
    const t = await page.evaluate(() => {
      const $ = (x) => document.querySelectorAll(x), shown = (x) => { const e = document.getElementById(x); return Boolean(e && e.getClientRects().length); };
      const g = document.querySelector('.grout')?.getBoundingClientRect(), c = document.querySelector('.cells').getBoundingClientRect();
      return { mine: $('.cells .mine').length, bolt: $('.cells .bolt').length, drawn: $('[data-l=pieces] > g').length, lying: $('.slot .lean').length, places: $('.slot svg').length, trayShown: shown('tray'), moves: parseInt(document.getElementById('moves').textContent, 10), won: document.getElementById('board').classList.contains('won'),
        shut: $('[data-l=flowers] .flower:not(.open)').length, lesson: shown('lesson'), teaching: document.body.classList.contains('teaching'), replay: shown('replay'), dialogs: $('dialog[open]').length, ghost: $('.ghost').length, held: $('.held').length, off: g ? Math.abs(g.left - c.left) + Math.abs(g.bottom - c.bottom) : 0, wide: document.documentElement.scrollWidth - innerWidth, data: localStorage.getItem('slantlight') };
    });
    if (t.drawn !== t.mine + t.bolt) wrong(`${t.drawn} pieces drawn, ${t.mine + t.bolt} on the board`);
    if (t.trayShown && t.lying + t.mine !== t.places) wrong(`tray ${t.lying} + board ${t.mine}, places ${t.places}`);
    if (!t.teaching && t.moves < t.mine) wrong(`${t.moves} moves for ${t.mine} pieces`);
    if (t.won && t.shut) wrong('won with a closed flower'); if (t.replay && t.shut) wrong('"Play it again" on an unsolved board');
    if (t.lesson !== t.teaching) wrong('lesson shown and not taught, or the other way round');
    if (t.dialogs > 1) wrong(`${t.dialogs} dialogs open`); if (t.ghost || t.held) wrong('a dragged piece was left behind'); if (t.off > 3) wrong('squares beside the drawing'); if (t.wide > 0) wrong(`${t.wide}px too wide`);
    const d = JSON.parse(t.data ?? '{}');
    for (const [day, r] of Object.entries(d.results ?? {})) { first[day] ??= JSON.stringify(r); if (first[day] !== JSON.stringify(r)) { wrong(`first result of ${day} changed`); first[day] = JSON.stringify(r); } if (r.moves < r.fewest) wrong(`${day}: ${r.moves} moves, fewest ${r.fewest}`); }
    for (const day of Object.keys(first)) if (!d.results?.[day]) { wrong(`result of ${day} lost`); delete first[day]; }
  }
}));
await browser.close(); server.close();
console.log(`${actions} actions, ${solved} puzzles solved, seed ${seed}`); console.log(bad.size ? `PROBLEMS\n${[...bad].slice(0, 20).join('\n')}` : 'no problems'); process.exitCode = bad.size ? 1 : 0;
