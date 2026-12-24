/** Draws a board as SVG with a grid of real buttons on top. Knows how things look, not what the rules are. */
import { DX, DY, trace } from './rules.js';

const U = 60, EDGE = 16;
const DIRS = ['right', 'down', 'left', 'up'];
const at = (p, c) => [(c % p.w) * U + U / 2, Math.floor(c / p.w) * U + U / 2];
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEED = 24;

export const pieceArt = (type, slant, bolted) => `${bolted ? '<circle class="plate" r="26"/><circle class="screw" cx="0" cy="-20.5" r="2"/><circle class="screw" cx="0" cy="20.5" r="2"/><circle class="screw" cx="-20.5" r="2"/><circle class="screw" cx="20.5" r="2"/>' : ''}
  <g class="lean" style="transform:rotate(${slant ? 45 : -45}deg)"><rect class="under" x="-27" y="-2" width="54" height="9" rx="4.5"/>${type === 'half'
    ? '<rect class="half" x="-27" y="-6" width="54" height="11" rx="5.5"/><path class="gap" d="M-15 -.5h6M-3 -.5h6M9 -.5h6"/>'
    : '<rect class="glass" x="-27" y="-6" width="54" height="11" rx="5.5"/><path class="shine" d="M-20 -2.5h22"/>'}</g>`;
export const flowerArt = (light, open, soil = true) => {
  let g = '';
  if (light) for (let k = 0; k < 5; k++) g += `<path class="petal" transform="rotate(${k * 72})" d="M0 0L-8.500 -10 0 -25 8.500 -10z"/>`;
  else for (let k = 0; k < 10; k++) g += `<ellipse class="petal" transform="rotate(${k * 36})" cy="-14.500" rx="5.800" ry="10"/>`;
  return `${soil ? '<circle class="soil" r="26"/>' : ''}<g class="${light ? 'moonflower' : 'sunflower'}${open ? ' open' : ''}"><g class="petals">${g}</g><circle class="heart" r="6.500"/></g>`;
};

export class BoardView {
  constructor(root, handlers) {
    this.root = root; this.on = handlers; this.focus = 0; this.before = new Map();
    root.innerHTML = '<svg aria-hidden="true" fill="none"><g data-l="floor"></g><g data-l="warm"></g><g data-l="soil"></g><g data-l="light"></g><g data-l="flowers"></g><g data-l="walls"></g><g data-l="pieces"></g><g data-l="mark"></g></svg><div class="cells" role="grid" aria-label="Board"></div>';
    this.svg = root.querySelector('svg'); this.cells = root.querySelector('.cells');
    this.layer = Object.fromEntries([...this.svg.querySelectorAll('[data-l]')].map((g) => [g.dataset.l, g]));
    this.cells.addEventListener('keydown', (e) => this.#key(e));
    this.cells.addEventListener('focusin', (e) => { const c = Number(e.target.dataset?.cell); if (Number.isInteger(c)) this.#focusable(c); });
  }

  show(p) {
    this.p = p; this.before = new Map(); this.firstDraw = true;
    const W = p.w * U, H = p.h * U;
    this.svg.setAttribute('viewBox', `${-EDGE} ${-EDGE} ${W + 2 * EDGE} ${H + 2 * EDGE}`);
    this.root.style.setProperty('--n', p.w);
    this.root.style.setProperty('--edge', `${(EDGE / (W + 2 * EDGE)) * 100}%`);
    let s = `<rect class="frame" x="${-EDGE}" y="${-EDGE}" width="${W + 2 * EDGE}" height="${H + 2 * EDGE}" rx="10"/>`;
    for (let c = 0; c < p.w * p.h; c++) { const [x, y] = at(p, c); s += `<rect class="tile${(c % p.w + Math.floor(c / p.w)) % 2 ? ' alt' : ''}" x="${x - U / 2}" y="${y - U / 2}" width="${U}" height="${U}"/>`; }
    for (const w of p.windows) {
      const [x, y] = at(p, w.cell), ex = x - DX[w.dir] * (U / 2 + EDGE / 2), ey = y - DY[w.dir] * (U / 2 + EDGE / 2);
      s += `<g class="window ${w.light ? 'moon' : 'sun'}" transform="translate(${ex} ${ey}) rotate(${w.dir * 90})"><rect x="-8" y="-24" width="16" height="48" rx="3"/><path d="M-3 -16l5 4-5 4M-3 8l5 4-5 4"/></g>`;
    }
    this.layer.floor.innerHTML = s;
    this.layer.walls.innerHTML = p.walls.map((c) => { const [x, y] = at(p, c); return `<g transform="translate(${x} ${y})"><rect class="wall-side" x="-26" y="-20" width="52" height="47" rx="6"/><rect class="wall" x="-26" y="-26" width="52" height="46" rx="6"/><rect class="wall-top" x="-19" y="-19" width="38" height="32" rx="3"/></g>`; }).join('');
    const each = (art) => p.flowers.map((f) => { const [x, y] = at(p, f.cell); return `<g transform="translate(${x} ${y})">${art(f)}</g>`; }).join('');
    // The light runs over the soil and under the petals.
    this.layer.soil.innerHTML = each(() => '<circle class="soil" r="26"/>');
    this.layer.flowers.innerHTML = each((f) => flowerArt(f.light, false, false));
    this.layer.mark.innerHTML = '';
    this.cells.innerHTML = Array.from({ length: p.h }, (_, y) => `<div role="row">${Array.from({ length: p.w }, (_, x) => `<button type="button" role="gridcell" data-cell="${y * p.w + x}" tabindex="-1"></button>`).join('')}</div>`).join('');
    this.buttons = [...this.cells.querySelectorAll('button')];
    this.#focusable(Math.min(this.focus, this.buttons.length - 1));
  }

  /** Draws pieces and light. New light runs out from where it changed; the rest stays put. Returns how long that takes. */
  draw(pieces, { selected = null, still = false } = {}) {
    const p = this.p, t = trace(p, pieces), key = (s) => `${s.cell}.${s.dir}.${s.light}.${s.out}`, now = new Map();
    const fresh = t.steps.filter((s) => !this.before.has(key(s))), first = Math.min(...fresh.map((s) => s.at));
    const quiet = still || calm(), delay = (s) => (quiet || this.before.has(key(s)) ? null : (s.at - first) * SPEED);
    const rays = [[], []], warm = new Map(), hit = new Map();
    for (const s of t.steps) {
      now.set(key(s), true);
      const [x, y] = at(p, s.cell), d = delay(s), h = U / 2;
      const ray = (x1, y1, x2, y2, extra) => rays[s.light].push(`<path class="${d === null ? '' : 'new'}" ${d === null ? '' : `style="--d:${d + extra}ms"`} pathLength="1" d="M${x1} ${y1}L${x2} ${y2}"/>`);
      ray(x - DX[s.dir] * h, y - DY[s.dir] * h, x, y, 0);
      for (const o of s.out) ray(x, y, x + DX[o] * h, y + DY[o] * h, SPEED / 2);
      const tile = warm.get(s.cell); if (!tile || tile.light) warm.set(s.cell, { light: s.light, d });
      if (!hit.has(`${s.cell}.${s.light}`)) hit.set(`${s.cell}.${s.light}`, d ?? 0);
    }
    this.layer.warm.innerHTML = [...warm].map(([c, w]) => { const [x, y] = at(p, c); return `<rect class="${w.light ? 'cool' : 'warm'}${w.d === null ? '' : ' new'}" ${w.d === null ? '' : `style="--d:${w.d}ms"`} x="${x - U / 2}" y="${y - U / 2}" width="${U}" height="${U}"/>`; }).join('');
    this.layer.light.innerHTML = `<g class="sunray wide">${rays[0].join('')}</g><g class="sunray core">${rays[0].join('')}</g><g class="moonray wide">${rays[1].join('')}</g>`
      + `<path class="moonray dots" d="${t.steps.filter((s) => s.light).map((s) => { const [x, y] = at(p, s.cell); return `M${x - DX[s.dir] * 24} ${y - DY[s.dir] * 24}L${x - DX[s.dir] * 6} ${y - DY[s.dir] * 6}` + s.out.map((o) => `M${x + DX[o] * 6} ${y + DY[o] * 6}L${x + DX[o] * 24} ${y + DY[o] * 24}`).join(''); }).join('')}"/>`;
    p.flowers.forEach((f, i) => { const g = this.layer.flowers.children[i], open = t.lit.has(i); g.style.setProperty('--d', `${quiet ? 0 : hit.get(`${f.cell}.${f.light}`) ?? 0}ms`); g.children[0].classList.toggle('open', open); });
    this.#pieces(pieces, selected, quiet);
    this.before = now;
    this.#labels(pieces, t);
    return fresh.length && !quiet ? (Math.max(...fresh.map((s) => s.at)) - first + 1) * SPEED : 0;
  }

  #pieces(pieces, selected, quiet) {
    const box = this.layer.pieces, keep = new Map([...box.children].map((g) => [Number(g.dataset.c), g]));
    for (const [c, x] of pieces) {
      let g = keep.get(c);
      keep.delete(c);
      if (!g || g.dataset.t !== x.type + x.bolted) {
        g?.remove();
        const [px, py] = at(this.p, c);
        box.insertAdjacentHTML('beforeend', `<g data-c="${c}" data-t="${x.type + x.bolted}" transform="translate(${px} ${py})"><g class="piece ${x.bolted || quiet || this.firstDraw ? '' : 'drop'}">${pieceArt(x.type, x.slant, x.bolted)}</g></g>`);
        g = box.lastElementChild;
      } else g.querySelector('.lean').style.transform = `rotate(${x.slant ? 45 : -45}deg)`;
      g.classList.toggle('selected', c === selected);
    }
    for (const g of keep.values()) g.remove();
    this.firstDraw = false;
  }

  #labels(pieces, t) {
    const p = this.p, lit = new Map();
    for (const s of t.steps) lit.set(s.cell, (lit.get(s.cell) ?? new Set()).add(s.light ? 'moonlight' : 'sunlight'));
    this.buttons.forEach((b, c) => {
      const x = pieces.get(c), f = p.flowers.findIndex((q) => q.cell === c);
      const win = p.windows.filter((w) => w.cell === c).map((w) => `, ${w.light ? 'moonlight' : 'sunlight'} enters here going ${DIRS[w.dir]}`).join('');
      const what = p.walls.includes(c) ? 'stone' : f >= 0 ? `${p.flowers[f].light ? 'moon' : 'sun'} flower, ${t.lit.has(f) ? 'open' : 'closed'}`
        : x ? `${x.bolted ? 'bolted ' : ''}${x.type === 'half' ? 'half-mirror' : 'mirror'} leaning ${x.slant ? 'left' : 'right'}` : 'empty';
      b.setAttribute('aria-label', `Row ${Math.floor(c / p.w) + 1}, column ${(c % p.w) + 1}: ${what}${win}${lit.has(c) && f < 0 ? `, in ${[...lit.get(c)].join(' and ')}` : ''}`);
      b.className = x ? (x.bolted ? 'bolt' : 'mine') : p.walls.includes(c) || f >= 0 ? 'shut' : 'free';
    });
  }

  mark(cell) {
    if (cell === null) { this.layer.mark.innerHTML = ''; return; }
    const [x, y] = at(this.p, cell);
    this.layer.mark.innerHTML = `<rect class="hint" x="${x - 28}" y="${y - 28}" width="56" height="56" rx="8"/>`;
  }
  /** The whole room warms up, spreading from the flowers. */
  celebrate() {
    const p = this.p;
    this.root.classList.add('won');
    [...this.layer.floor.querySelectorAll('.tile')].forEach((r, c) => {
      const near = Math.min(...p.flowers.map((f) => Math.hypot((f.cell % p.w) - (c % p.w), Math.floor(f.cell / p.w) - Math.floor(c / p.w))));
      r.style.setProperty('--d', `${calm() ? 0 : Math.round(near * 110)}ms`);
    });
  }
  rest() { this.root.classList.remove('won'); }

  cellAt(x, y) {
    const r = this.cells.getBoundingClientRect(), cx = Math.floor(((x - r.left) / r.width) * this.p.w), cy = Math.floor(((y - r.top) / r.height) * this.p.h);
    return cx >= 0 && cy >= 0 && cx < this.p.w && cy < this.p.h ? cy * this.p.w + cx : -1;
  }
  #focusable(c) { this.buttons[this.focus]?.setAttribute('tabindex', '-1'); this.focus = c; this.buttons[c]?.setAttribute('tabindex', '0'); }
  #key(e) {
    const step = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 }[e.key];
    if (step !== undefined) {
      const x = (this.focus % this.p.w) + DX[step], y = Math.floor(this.focus / this.p.w) + DY[step];
      if (x >= 0 && y >= 0 && x < this.p.w && y < this.p.h) { this.#focusable(y * this.p.w + x); this.buttons[this.focus].focus(); }
      e.preventDefault();
    } else if (['Backspace', 'Delete'].includes(e.key)) { this.on.lift(this.focus); e.preventDefault(); }
  }
}
