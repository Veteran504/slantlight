import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { worker } from '../tools/stamp.js';
const read = (f) => fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('the offline list is up to date (run "node tools/stamp.js" after changing docs/)', () => assert.equal(read('sw.js'), worker()));
test('nothing is fetched from another site', () => { for (const f of ['index.html', 'css/style.css', 'js/app.js', 'js/view.js', 'js/daily.js']) for (const [u] of read(f).matchAll(/(?:https?:)?\/\/[\w.-]+\.\w+[^\s'"<)]*/g)) assert.match(u, /^https:\/\/(?:github\.com\/Veteran504\/slantlight|veteran504\.github\.io\/slantlight\/share\.png)$/, `${f}: ${u}`); });
