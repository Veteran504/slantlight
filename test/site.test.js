import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { worker } from '../tools/stamp.js';
import { bouquet, flowerArt, variety } from '../docs/js/flowers.js';
import { dayOf, weekday } from '../docs/js/dates.js';
const read = (f) => fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('the offline list is up to date (run "node tools/stamp.js" after changing docs/)', () => assert.equal(read('sw.js'), worker()));
test('nothing is fetched from another site', () => { for (const f of ['index.html', 'css/style.css', 'js/app.js', 'js/view.js', 'js/daily.js']) for (const [u] of read(f).matchAll(/(?:https?:)?\/\/[\w.-]+\.\w+[^\s'"<)]*/g)) assert.match(u, /^https:\/\/(?:github\.com\/Veteran504\/slantlight|veteran504\.github\.io\/slantlight\/share\.png)$/, `${f}: ${u}`); });
test('a different flower every day: none comes back within a month, and all take their turn', () => {
  const shown = (d) => { const v = variety(d, weekday(d) > 4 ? 1 : 0); return v.name + v.colour[0]; }, months = new Map(), seen = [new Set(), new Set()];
  for (let n = 1; n <= 1500; n++) {
    const d = dayOf(n), m = d.slice(0, 7); months.set(m, [...(months.get(m) ?? []), shown(d)]);
    for (const light of [0, 1]) { const v = variety(d, light); assert.ok(v.art && v.heart && v.colour, d); seen[light].add(v.name + v.colour[0]); assert.match(flowerArt(light, true, d), /class="p"/); }
  }
  for (const [m, list] of months) assert.equal(new Set(list).size, list.length, m);
  assert.equal(seen[0].size, 30); assert.equal(seen[1].size, 12);
  for (let i = 1; i <= 6; i++) assert.ok(!/NaN|undefined/.test(bouquet(Array(i).fill({ light: i % 2 }), '2026-12-24')));
});
test('text can be read everywhere, also where a band of light runs behind it', () => {
  const css = read('css/style.css'), sets = [/:root, \[data-theme=glasshouse\] \{([^}]*)\}/, /:root\[data-sky=dusk\], \[data-sky=dusk\] \[data-theme=glasshouse\] \{([^}]*)\}/, /:root:not\(\[data-sky\]\) \{([^}]*)\}/].map((re) => Object.fromEntries([...re.exec(css)[1].matchAll(/--([\w]+): (#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]])));
  const lum = (h) => [0, 1, 2].map((i) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.deepEqual(sets[1], sets[2], 'dusk is the same before and after the script runs');
  for (const [i, c] of sets.entries()) for (const text of ['ink', 'soft']) for (const on of ['page', 'shaft', 'leaving', 'moonshaft', 'sheet']) assert.ok(ratio(c[text], c[on]) >= 4.5, `${i ? 'dusk' : 'day'}: ${text} on ${on} is ${ratio(c[text], c[on]).toFixed(2)}`);
});
test('every module the page needs is fetched at once, not one after another', () => {
  const need = new Set(), walk = (f) => { if (need.has(f)) return; need.add(f); for (const [, g] of read(`js/${f}`).matchAll(/^import [^;]*?from '\.\/([\w-]+\.js)'/gm)) walk(g); };
  walk('app.js'); need.delete('app.js');
  assert.deepEqual([...read('index.html').matchAll(/modulepreload" fetchpriority="low" href="js\/([\w-]+\.js)"/g)].map((m) => m[1]).sort(), [...need].sort());
});
test('the page only uses characters the font was cut down to', () => {
  const kept = /^[\x20-\x7e\n\u00a0\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00d7\u00b7]*$/, html = read('index.html').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  assert.match(html, kept); for (const f of ['app.js', 'game.js', 'lessons.js', 'practice.js', 'view.js', 'themes.js']) assert.match(read(`js/${f}`), kept, f);
});
