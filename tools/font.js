/** Cuts the typeface down to the characters the game can show, for a faster first visit. Needs "npm install". */
import fs from 'node:fs';
import subset from 'subset-font';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const full = fs.readFileSync(at('../node_modules/@fontsource-variable/ysabeau-office/files/ysabeau-office-latin-wght-normal.woff2'));
const small = await subset(full, `${latin}\u00a0‘’“”–—…×·`, { targetFormat: 'woff2', variationAxes: { wght: { min: 500, max: 600, default: 500 } } });
fs.writeFileSync(at('../docs/font/ysabeau.woff2'), small);
console.log(`${full.length} -> ${small.length} bytes`);
