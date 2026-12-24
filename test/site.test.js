import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { worker } from '../tools/stamp.js';
import { bouquet, flowerArt, variety } from '../docs/js/flowers.js';
import { dayOf } from '../docs/js/dates.js';
const read = (f) => fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('the offline list is up to date (run "node tools/stamp.js" after changing docs/)', () => assert.equal(read('sw.js'), worker()));
test('nothing is fetched from another site', () => { for (const f of ['index.html', 'css/style.css', 'js/app.js', 'js/view.js', 'js/daily.js']) for (const [u] of read(f).matchAll(/(?:https?:)?\/\/[\w.-]+\.\w+[^\s'"<)]*/g)) assert.match(u, /^https:\/\/(?:github\.com\/Veteran504\/slantlight|veteran504\.github\.io\/slantlight\/share\.png)$/, `${f}: ${u}`); });
test('every day has a flower, varieties change often, and the same day always grows the same one', () => {
  const seen = [new Map(), new Map()];
  for (let n = 1; n <= 1500; n++) for (const light of [0, 1]) { const d = dayOf(n), v = variety(d, light), k = v.name + v.colour[0]; assert.ok(v.art && v.heart, d); assert.equal(variety(d, light).name, v.name); assert.match(flowerArt(light, true, d), /class="p"/); seen[light].set(k, (seen[light].get(k) ?? 0) + 1); }
  assert.equal(seen[0].size, 30); assert.equal(seen[1].size, 12); for (const m of seen) assert.ok(Math.max(...m.values()) < (1500 / m.size) * 1.6);
  for (let i = 1; i <= 6; i++) assert.ok(!/NaN|undefined/.test(bouquet(Array(i).fill({ light: i % 2 }), '2026-12-24')));
});
