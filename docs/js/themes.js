/** The colour themes. Their colours are in css/style.css; js/early.js puts the chosen one on the page before it is painted. */
import { flowerArt } from './flowers.js';
import { pieceArt, planterArt } from './view.js';

export const THEME_KEY = 'slantlight theme';
export const THEMES = [{ id: 'glasshouse', name: 'Glasshouse' }, { id: 'tiles', name: 'Blue tiles' }, { id: 'vinery', name: 'Vinery' }, { id: 'brick', name: 'Brick' }, { id: 'contrast', name: 'High contrast' }];
const known = (id) => (THEMES.some((t) => t.id === id) ? id : THEMES[0].id);
export const theme = () => known(document.documentElement.dataset.theme);
export function setTheme(id, storage) {
  document.documentElement.dataset.theme = known(id);
  if (storage) try { storage.setItem(THEME_KEY, known(id)); } catch { /* then only for this visit */ }
}
/** A corner of the glasshouse in a theme's own colours: light from outside, a mirror, a planter, an open flower. */
export function scene(id) {
  const tile = (x, y) => `<rect class="tile${(x + y) % 2 ? ' alt' : ''}" x="${24 + x * 24}" y="${8 + y * 24}" width="23.500" height="23.500"/>`;
  return `<svg data-theme="${id}" viewBox="0 0 128 64" fill="none" aria-hidden="true"><rect class="scene-page" width="128" height="64"/><rect class="scene-shaft" y="14" width="20" height="11.500"/><path class="frame" d="M18 2H128V62H18z"/><path class="grout" d="M24 8H128V56H24z"/>${[0, 1, 2, 3, 4].flatMap((x) => [0, 1].map((y) => tile(x, y))).join('')}
    <g class="sunray wide" style="stroke-width:7"><path d="M18 19.750H83.750V44"/></g><g class="sunray core" style="stroke-width:3"><path d="M18 19.750H83.750V44"/></g>
    <g transform="translate(83.750 19.750) scale(.42)">${pieceArt('mirror', 1, false)}</g><g transform="translate(83.750 43.750) scale(.4)">${flowerArt(0, true)}</g><g transform="translate(35.750 44.500) scale(.4)">${planterArt(3)}</g></svg>`;
}
