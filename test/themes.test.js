/** Every theme has to stay readable, by day and at dusk, also where a band of light lies under the words. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES } from '../docs/js/themes.js';

const css = fs.readFileSync(new URL('../docs/css/style.css', import.meta.url), 'utf8'), blocks = [...css.matchAll(/([^{}]+)\{([^{}]*--page:[^{}]*)\}/g)].map((m) => ({ of: m[1].split('*/').at(-1).trim(), names: Object.fromEntries([...m[2].matchAll(/--([\w]+):\s*(#[0-9a-f]{6})\b/g)].map((x) => [x[1], x[2]])) }));
const find = (id, dusk) => blocks.find((b) => b.of.includes(`[data-theme=${id}]`) && b.of.includes('dusk') === dusk)?.names;
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const base = find('glasshouse', false);

for (const { id, name } of THEMES) for (const dusk of [false, true]) test(`${name}, ${dusk ? 'dusk' : 'day'}: words, pieces and light stand out`, () => {
  const day = find(id, false), own = find(id, dusk); assert.ok(day && own, 'the theme is in the style sheet');
  const c = { ...base, ...day, ...own }, low = [];
  for (const k of Object.keys(find('glasshouse', dusk))) assert.ok(own[k], `--${k} is missing`);
  const need = (a, b, n) => { const r = contrast(c[a], c[b]); if (r < n) low.push(`${a} on ${b}: ${r.toFixed(2)}, needs ${n}`); };
  for (const under of ['page', 'shaft', 'leaving', 'moonshaft', 'sheet', 'bench']) need('ink', under, 4.5);
  for (const under of ['page', 'shaft', 'leaving', 'moonshaft', 'sheet']) need('soft', under, 4.5);
  need('page', 'ink', 4.5); need('deep', 'paint', 7); need('deep', 'on', 4.5);
  // What the game is about: light, pieces and planters on the floor.
  for (const x of ['sun', 'core', 'moon', 'metal', contrast(c.frame, c.floor) < 3 ? 'rebate' : 'frame']) for (const floor of ['floor', 'floor2']) need(x, floor, 3);
  need('sun', 'sunlit', 2); need('dots', 'moon', 3); need('frame', 'page', dusk ? 3 : 1); need('bed', 'dark', 3);
  assert.deepEqual(low, []);
});
