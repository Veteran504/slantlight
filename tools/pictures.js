/** Makes the README screenshot and the picture shown when the game's address is shared. Needs "npm install" and Edge. */
import { chromium } from 'playwright-core';
import { serve } from './serve.js';
import { puzzleOf } from '../docs/js/daily.js';
const day = '2026-12-19', p = await puzzleOf(day), s = await serve(), b = await chromium.launch({ channel: 'msedge' });
const context = await b.newContext({ viewport: { width: 1200, height: 800 } });
await context.addInitScript(() => localStorage.setItem('slantlight', '{"seen":["mirror","bolted","half","moon"]}'));
const page = await context.newPage();
await page.goto(`http://localhost:${s.address().port}/#${day}`);
await page.waitForSelector('.cells button');
const a = p.solutions[0];
for (const c of a.turned) await page.click(`[data-cell="${c}"]`);
for (const [c, x] of a.placed) { await page.click(`[data-cell="${c}"]`); if (x.slant) await page.click(`[data-cell="${c}"]`); }
await page.waitForSelector('#result[open]'); await page.click('#result [data-close]'); await page.mouse.move(5, 5); await page.waitForTimeout(400);
await page.screenshot({ path: 'media/screenshot.png' });
await page.setViewportSize({ width: 1200, height: 630 }); await page.waitForTimeout(200);
await page.addStyleTag({ content: 'nav,.side,.top{display:none!important} header{position:absolute;left:650px;top:210px;max-width:480px!important;margin:0!important;display:block!important} h1{font-size:92px!important} header::after{content:"A daily puzzle of light and mirrors";display:block;font-size:32px;line-height:1.25;color:#b9cbb9;margin-top:14px;width:420px} main{position:absolute;left:22px;top:22px;display:block!important;width:586px}' });
await page.screenshot({ path: 'docs/share.png' });
await b.close(); s.close();
