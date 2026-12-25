/** The flowers. A different one every day, worked out from the date: rounded petals for the sun, pointed ones for the moon. */
import { numberOf, weekday } from './dates.js';

const petal = (n, d, turn = 0) => Array.from({ length: n }, (_, k) => `<path transform="rotate(${(360 / n) * k + turn})" d="${d}"/>`).join('');
const round = (w, top, foot = 0) => `M0 ${-foot}C${-w} ${-foot - 4} ${-w} ${-top} 0 ${-top}S${w} ${-foot - 4} 0 ${-foot}`;
const point = (w, top, belly = 0.45) => `M0 0C${-w} ${-top * belly * 0.6} ${-w * 0.8} ${-top * belly * 1.3} 0 ${-top}C${w * 0.8} ${-top * belly * 1.3} ${w} ${-top * belly * 0.6} 0 0`;
const NOTCHED = 'M0 0C-10 -8 -11 -20 -6 -24L-3 -22 0 -24.500 3 -22 6 -24C11 -20 10 -8 0 0';
const dots = (n, r, size) => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI; return `<circle cx="${(Math.cos(a) * r).toFixed(1)}" cy="${(Math.sin(a) * r).toFixed(1)}" r="${size}"/>`; }).join('');

const SUN = [
  { name: 'marigold', art: `<g class="p">${petal(12, round(6.5, 25))}</g><g class="q">${petal(9, round(5.5, 16), 14)}</g>`, heart: 4 },
  { name: 'poppy', art: `<g class="p">${petal(5, round(17, 25))}</g>`, heart: 5, seeds: dots(9, 8.5, 1.4) },
  { name: 'gerbera', art: `<g class="p">${petal(16, round(4.2, 25))}</g>`, heart: 7 },
  { name: 'cosmos', art: `<g class="p">${petal(8, NOTCHED)}</g>`, heart: 5 },
  { name: 'zinnia', art: `<g class="p">${petal(11, round(8, 25))}</g><g class="q">${petal(11, round(6.5, 18), 16)}</g><g class="p">${petal(8, round(5, 11))}</g>`, heart: 3 },
  { name: 'anemone', art: `<g class="p">${petal(7, round(12, 25))}</g><g class="q">${petal(7, round(5, 12))}</g>`, heart: 4.5, seeds: dots(12, 7.5, 1) },
];
const MOON = [
  { name: 'starflower', art: `<g class="p">${petal(5, 'M0 0L-9 -10 0 -26 9 -10z')}</g>`, heart: 5 },
  { name: 'rain lily', art: `<g class="p">${petal(6, point(9, 26))}</g>`, heart: 4, seeds: dots(6, 7, 1.2) },
  { name: 'moon aster', art: `<g class="p">${petal(8, 'M0 0L-5 -11 0 -26 5 -11z')}</g><g class="q">${petal(8, 'M0 0L-4 -8 0 -17 4 -8z', 22.5)}</g>`, heart: 4 },
  { name: 'jasmine', art: `<g class="p">${petal(5, point(14, 26, 0.55))}</g>`, heart: 3.5 },
];
const SUN_COLOURS = [['#ff8a2a', '#ffb257'], ['#f4583c', '#ff8d70'], ['#ff8f7a', '#ffc2b3'], ['#f27ba2', '#ffb3ca'], ['#ffe6d3', '#f7a98a']];
const MOON_COLOURS = [['#f5fbff', '#cfeaf7'], ['#d6effb', '#f5fbff'], ['#e3f6ea', '#bfe6d2']];

/** Which flower grows on a day. All varieties take their turn, so none comes back within a month.
 *  Without a day (in lessons): marigold and starflower. */
export function variety(day, light) {
  const kinds = light ? MOON : SUN, colours = light ? MOON_COLOURS : SUN_COLOURS, all = kinds.length * colours.length;
  if (!day) return { ...kinds[0], colour: colours[0] };
  // Weekdays are counted on their own for the sun and weekend days for the moon: those are the ones Past days shows.
  const w = weekday(day), week = (numberOf(day) + 1 - w - 1) / 7, turn = light ? week * 2 + (w % 5) : week * 5 + (w < 5 ? w : w + 9);
  const i = ((((turn * (light ? 5 : 7)) % all) + all) % all);
  return { ...kinds[i % kinds.length], colour: colours[Math.floor(i / kinds.length)] };
}
/** A shut flower shows its petals in a dimmer shade. Mixed here and not in the style sheet, for browsers that can't mix colours. */
const dim = (c) => `#${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.74 + [0x3b, 0x2a, 0x20][(i - 1) / 2] * 0.26).toString(16).padStart(2, '0')).join('')}`;
const POT = { 0: '<circle class="soil" r="26"/>', 1: '<path class="soil" d="M-4 -26.500Q0 -29.500 4 -26.500L26.500 -4Q29.500 0 26.500 4L4 26.500Q0 29.500 -4 26.500L-26.500 4Q-29.500 0 -26.500 -4z"/>' };
/** Round beds hold sun flowers, diamond ones moon flowers, so the two never differ by colour alone. */
export const bedArt = (light) => POT[light];
export function flowerArt(light, open, day, bed = true) {
  const v = variety(day, light);
  return `${bed ? POT[light] : ''}<g class="flower ${light ? 'moon' : 'sun'}${open ? ' open' : ''}" style="--p:${v.colour[0]};--q:${v.colour[1]};--s:${dim(v.colour[0])}"><g class="sepals">${petal(light ? 4 : 6, light ? 'M0 0L-6 -9 0 -20 6 -9z' : round(8, 18), light ? 45 : 0)}</g><g class="petals">${v.art}<g class="heart"><circle r="${v.heart}"/>${v.seeds ?? ''}</g></g></g>`;
}
/** The day's flowers in a bunch, for the result. */
export function bouquet(flowers, day) {
  const n = flowers.length, spread = [0, 0, 44, 62, 74, 84, 90][n] ?? 90;
  const at = flowers.map((f, i) => { const a = ((i - (n - 1) / 2) / Math.max(1, (n - 1) / 2)) * (spread / 2) * (Math.PI / 180); return { f, x: 150 + Math.sin(a) * 128, y: 168 - Math.cos(a) * (i % 2 ? 128 : 104) }; });
  return `<svg viewBox="0 0 300 172" fill="none" aria-hidden="true">${at.map((p) => `<path class="stem" d="M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${((p.x + 150) / 2).toFixed(1)} ${((p.y + 172) / 2 + 14).toFixed(1)} 150 176"/>`).join('')}<path class="leaf" d="M146 150Q104 150 92 118 132 118 146 150M154 156Q190 158 206 130 168 126 154 156"/>${at.map((p) => `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(1.35)">${flowerArt(p.f.light, true, day, false)}</g>`).join('')}</svg>`;
}
