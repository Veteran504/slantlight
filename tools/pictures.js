/** Makes the README screenshot and the picture shown when the game's address is shared. Needs "npm install" and Edge. */
import { chromium } from 'playwright-core';
import { serve } from './serve.js';
import { puzzleOf } from '../docs/js/daily.js';
const s = await serve(), b = await chromium.launch({ channel: 'msedge' });
/** A page with this day's puzzle solved. */
async function solved(day) {
  const context = await b.newContext({ viewport: { width: 1200, height: 800 } }), page = await context.newPage(), a = (await puzzleOf(day)).solutions[0];
  await context.addInitScript(() => localStorage.setItem('slantlight', '{"seen":["mirror","bolted","half","moon"]}'));
  await page.goto(`http://localhost:${s.address().port}/#${day}`);
  await page.waitForSelector('.cells button');
  for (const c of a.turned) await page.click(`[data-cell="${c}"]`);
  for (const [c, x] of a.placed) { await page.click(`#tray [data-type=${x.type}]`); await page.click(`[data-cell="${c}"]`); if (x.slant) await page.click(`[data-cell="${c}"]`); }
  await page.waitForSelector('#result[open]'); await page.click('#result [data-close]'); await page.mouse.move(5, 5); await page.waitForTimeout(700);
  return page;
}
await (await solved('2026-12-18')).screenshot({ path: 'media/screenshot.png' });
const page = await solved('2026-12-19');
await page.setViewportSize({ width: 1200, height: 630 }); await page.waitForTimeout(200);
await page.addStyleTag({ content: 'nav,.side,.top{display:none!important} body{display:block!important;min-height:630px!important;padding:0!important} header{position:absolute;left:712px;top:216px;width:440px!important;display:block!important} h1{font-size:92px!important;line-height:96px!important;font-weight:500!important} header::after{content:"A daily puzzle of light and mirrors";display:block;font-size:32px;line-height:40px;margin-top:12px} #board{position:absolute!important;left:72px;top:36px;width:558px!important}' });
await page.evaluate(() => { document.documentElement.scrollTop = 0; document.body.style.width = '1200px'; dispatchEvent(new Event('resize')); }); await page.waitForTimeout(300);
await page.screenshot({ path: 'docs/share.png' });
await b.close(); s.close();
