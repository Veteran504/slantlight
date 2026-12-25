/** Draws a board as SVG with a grid of real buttons on top. Knows how things look, not what the rules are. */
import { ahead, DX, DY, trace } from './rules.js';
import { bedArt, flowerArt } from './flowers.js';

const U = 60, EDGE = 16;
const DIRS = ['right', 'down', 'left', 'up'];
const at = (p, c) => [(c % p.w) * U + U / 2, Math.floor(c / p.w) * U + U / 2];
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEED = 24, ARRIVE = 420;

/** How far a piece is turned: mirrors lean, the slats of a louvre lie or stand. */
const angle = (type, slant) => (type === 'louvre' ? slant * 90 : slant ? 45 : -45);
const SLATS = [-15, -5, 5, 15].map((y) => `<rect class="slat" x="-19" y="${y - 2.5}" width="38" height="5" rx="1"/>`).join('');
export const pieceArt = (type, slant, bolted) => (type === 'louvre' ? `<g class="lean" style="transform:rotate(${angle(type, slant)}deg)">${SLATS}<path class="rails" d="M-21 -21V21M21 -21V21"/></g>` : `${bolted ? '<circle class="plate" r="26"/><path class="screw" d="M0 -23v5M0 18v5M-23 0h5M18 0h5"/>' : ''}
  <g class="lean" style="transform:rotate(${angle(type, slant)}deg)"><rect class="under" x="-28" y="-2" width="56" height="8" rx="3"/>${type === 'half'
    ? '<rect class="half" x="-28" y="-5" width="56" height="9" rx="3"/><path class="gap" d="M-17 -.5h7M-3.500 -.5h7M10 -.5h7"/>'
    : '<rect class="glass" x="-28" y="-5" width="56" height="9" rx="3"/><path class="shine" d="M-21 -2h24"/>'}<path class="clip" d="M-25 -5v9M25 -5v9"/></g>`);
/** A zinc planter with a clipped hedge. The leaves differ from square to square but never from day to day. */
export const planterArt = (cell) => {
  let r = cell * 7919 + 13, leaves = '';
  const rnd = (n) => (r = (r * 48271) % 2147483647) % n;
  for (let i = 0; i < 16; i++) leaves += `<ellipse class="l${rnd(3)}" transform="translate(${(i % 4) * 11 - 16.5 + rnd(5) - 2} ${Math.floor(i / 4) * 11 - 19.5 + rnd(5) - 2}) rotate(${rnd(180)})" rx="7.500" ry="3.800"/>`;
  return `<rect class="zinc-side" x="-26" y="-20" width="52" height="47" rx="4"/><rect class="zinc" x="-26" y="-26" width="52" height="46" rx="4"/><rect class="hedge" x="-22" y="-22" width="44" height="38" rx="2"/><svg x="-22" y="-22" width="44" height="38" viewBox="-22 -22 44 38">${leaves}</svg>`;
};

export class BoardView {
  constructor(root, sky, handlers) {
    this.root = root; this.sky = sky; this.bands = new Map();
    // Anything that can move the board moves the light outside with it.
    const moved = new ResizeObserver(() => this.#placeSky());
    for (const el of [document.body, ...document.body.children, ...root.parentElement.children]) moved.observe(el);
    document.fonts?.ready.then(() => this.#placeSky()); this.on = handlers; this.focus = 0; this.before = new Map();
    root.innerHTML = '<svg aria-hidden="true" fill="none"><g data-l="floor"></g><g data-l="warm"></g><g data-l="soil"></g><g data-l="light"></g><g data-l="flowers"></g><g data-l="walls"></g><g data-l="pieces"></g><g data-l="mark"></g></svg><div class="cells" role="grid" aria-label="Board"></div>';
    this.svg = root.querySelector('svg'); this.cells = root.querySelector('.cells');
    this.layer = Object.fromEntries([...this.svg.querySelectorAll('[data-l]')].map((g) => [g.dataset.l, g]));
    this.cells.addEventListener('keydown', (e) => this.#key(e));
    this.cells.addEventListener('focusin', (e) => { const c = Number(e.target.dataset?.cell); if (Number.isInteger(c)) this.#focusable(c); });
  }

  show(p, day) {
    this.p = p; this.day = day; this.before = new Map(); this.firstDraw = true;
    const W = p.w * U, H = p.h * U;
    this.svg.setAttribute('viewBox', `${-EDGE} ${-EDGE} ${W + 2 * EDGE} ${H + 2 * EDGE}`);
    this.root.style.setProperty('--n', p.w);
    this.root.style.setProperty('--edge', `${(EDGE / (W + 2 * EDGE)) * 100}%`);
    let s = `<rect class="frame" x="${-EDGE}" y="${-EDGE}" width="${W + 2 * EDGE}" height="${H + 2 * EDGE}" rx="6"/><rect class="rebate" x="-3" y="-3" width="${W + 6}" height="${H + 6}"/><rect class="grout" width="${W}" height="${H}"/>`;
    for (let c = 0; c < p.w * p.h; c++) { const [x, y] = at(p, c); s += `<rect class="tile${(c % p.w + Math.floor(c / p.w)) % 2 ? ' alt' : ''}" x="${x - U / 2 + 0.7}" y="${y - U / 2 + 0.7}" width="${U - 1.4}" height="${U - 1.4}" rx="1.500"/>`; }
    for (const w of p.windows) {
      const [x, y] = at(p, w.cell), ex = x - DX[w.dir] * (U / 2 + EDGE / 2), ey = y - DY[w.dir] * (U / 2 + EDGE / 2);
      s += `<g class="window ${w.light ? 'moon' : 'sun'}" transform="translate(${ex} ${ey}) rotate(${w.dir * 90})"><rect x="-8" y="-24" width="16" height="48"/><path d="M-8 -24h16M-8 24h16M-8 -8.500h16M-8 8.500h16"/></g>`;
    }
    this.layer.floor.innerHTML = s;
    this.layer.walls.innerHTML = p.walls.map((c) => { const [x, y] = at(p, c); return `<g transform="translate(${x} ${y})">${planterArt(c)}</g>`; }).join('');
    const each = (art) => p.flowers.map((f) => { const [x, y] = at(p, f.cell); return `<g transform="translate(${x} ${y})">${art(f)}</g>`; }).join('');
    // The light runs over the soil and under the petals.
    this.layer.soil.innerHTML = each((f) => bedArt(f.light));
    this.layer.flowers.innerHTML = each((f) => flowerArt(f.light, false, day, false));
    this.bands.clear(); this.sky.innerHTML = '';
    for (const w of p.windows) this.#band(`w${w.cell}`, w.cell, (w.dir + 2) % 4, w.light, 48, 'shaft');
    this.layer.mark.innerHTML = '';
    this.cells.innerHTML = Array.from({ length: p.h }, (_, y) => `<div role="row">${Array.from({ length: p.w }, (_, x) => `<button type="button" role="gridcell" data-cell="${y * p.w + x}" tabindex="-1"></button>`).join('')}</div>`).join('');
    this.buttons = [...this.cells.querySelectorAll('button')];
    this.#focusable(Math.min(this.focus, this.buttons.length - 1));
  }

  /** Draws pieces and light. New light runs out from where it changed; the rest stays put. Returns how long that takes. */
  draw(pieces, { selected = null, still = false, arrive = false } = {}) {
    const p = this.p, t = trace(p, pieces), key = (s) => `${s.cell}.${s.dir}.${s.light}.${s.out}`, now = new Map();
    const fresh = t.steps.filter((s) => !this.before.has(key(s))), first = Math.min(...fresh.map((s) => s.at));
    const quiet = still || calm(), wait = arrive ? ARRIVE : 0, delay = (s) => (quiet || this.before.has(key(s)) ? null : (s.at - first) * SPEED + wait);
    this.sky.classList.toggle('arrive', arrive && !quiet);
    const leaving = new Set();
    const rays = [[], []], warm = new Map(), hit = new Map();
    for (const s of t.steps) {
      now.set(key(s), true);
      const [x, y] = at(p, s.cell), d = delay(s), h = U / 2;
      const ray = (x1, y1, x2, y2, extra) => rays[s.light].push(`<path class="${d === null ? '' : 'new'}" ${d === null ? '' : `style="--d:${d + extra}ms"`} pathLength="1" d="M${x1} ${y1}L${x2} ${y2}"/>`);
      const stop = s.out.length ? 0 : 20; // light ends at the slats of a shut louvre
      ray(x - DX[s.dir] * h, y - DY[s.dir] * h, x - DX[s.dir] * stop, y - DY[s.dir] * stop, 0);
      for (const o of s.out) {
        const gone = ahead(p, s.cell, o) < 0, far = gone ? h + EDGE : h;
        ray(x, y, x + DX[o] * far, y + DY[o] * far, SPEED / 2);
        if (gone) { const k = `o${s.cell}.${o}.${s.light}`; leaving.add(k); if (!this.bands.has(k)) this.#band(k, s.cell, o, s.light, s.light ? 13 : 16, 'leaving', d); }
      }
      const tile = warm.get(s.cell); if (!tile || tile.light) warm.set(s.cell, { light: s.light, d });
      if (!hit.has(`${s.cell}.${s.light}`)) hit.set(`${s.cell}.${s.light}`, d ?? 0);
    }
    for (const [k, b] of this.bands) if (k[0] === 'o' && !leaving.has(k)) { b.el.remove(); this.bands.delete(k); }
    this.#placeSky();
    this.layer.warm.innerHTML = [...warm].map(([c, w]) => { const [x, y] = at(p, c); return `<rect class="${w.light ? 'cool' : 'warm'}${w.d === null ? '' : ' new'}" ${w.d === null ? '' : `style="--d:${w.d}ms"`} x="${x - U / 2}" y="${y - U / 2}" width="${U}" height="${U}"/>`; }).join('');
    this.layer.light.innerHTML = `<g class="sunray wide">${rays[0].join('')}</g><g class="sunray core">${rays[0].join('')}</g><g class="moonray wide">${rays[1].join('')}</g>`
      + `<path class="moonray dots" d="${t.steps.filter((s) => s.light).map((s) => { const [x, y] = at(p, s.cell); return `M${x - DX[s.dir] * 24} ${y - DY[s.dir] * 24}L${x - DX[s.dir] * 6} ${y - DY[s.dir] * 6}` + s.out.map((o) => `M${x + DX[o] * 6} ${y + DY[o] * 6}L${x + DX[o] * 24} ${y + DY[o] * 24}`).join(''); }).join('')}"/>`;
    p.flowers.forEach((f, i) => { const g = this.layer.flowers.children[i], open = t.lit.has(i); g.style.setProperty('--d', `${quiet ? 0 : hit.get(`${f.cell}.${f.light}`) ?? 0}ms`); g.children[0].classList.toggle('open', open); });
    this.#pieces(pieces, selected, quiet);
    this.before = now;
    this.#labels(pieces, t);
    return fresh.length && !quiet ? (Math.max(...fresh.map((s) => s.at)) - first + 1) * SPEED + wait : 0;
  }

  #pieces(pieces, selected, quiet) {
    const box = this.layer.pieces, keep = new Map([...box.children].map((g) => [Number(g.dataset.c), g]));
    for (const [c, x] of pieces) {
      let g = keep.get(c);
      keep.delete(c);
      if (!g || g.dataset.t !== x.type + x.bolted) {
        g?.remove();
        const [px, py] = at(this.p, c);
        box.insertAdjacentHTML('beforeend', `<g data-c="${c}" data-t="${x.type + x.bolted}" transform="translate(${px} ${py})"><rect class="ring" x="-28.500" y="-28.500" width="57" height="57" rx="4"/><g class="piece ${x.bolted || quiet || this.firstDraw ? '' : 'drop'}">${pieceArt(x.type, x.slant, x.bolted)}</g></g>`);
        g = box.lastElementChild;
      } else g.querySelector('.lean').style.transform = `rotate(${angle(x.type, x.slant)}deg)`;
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
      const what = p.walls.includes(c) ? 'planter' : f >= 0 ? `${p.flowers[f].light ? 'moon' : 'sun'} flower, ${t.lit.has(f) ? 'open' : 'closed'}`
        : x?.type === 'louvre' ? `louvre, slats ${x.slant ? 'up and down' : 'left to right'}`
        : x ? `${x.bolted ? 'bolted ' : ''}${x.type === 'half' ? 'half-mirror' : 'mirror'} leaning ${x.slant ? 'left' : 'right'}` : 'empty';
      b.setAttribute('aria-label', `Row ${Math.floor(c / p.w) + 1}, column ${(c % p.w) + 1}: ${what}${win}${lit.has(c) && f < 0 ? `, in ${[...lit.get(c)].join(' and ')}` : ''}`);
      b.className = x ? (x.bolted ? 'bolt' : 'mine') : p.walls.includes(c) || f >= 0 ? 'shut' : 'free';
    });
  }

  /** Light outside the glasshouse: a band from the board's edge at this square to the edge of the page. */
  #band(key, cell, dir, light, width, kind, delay = null) {
    const el = document.createElement('i');
    el.className = `${kind} ${light ? 'moon' : 'sun'} to${dir}`;
    if (delay !== null) el.style.setProperty('--d', `${delay}ms`);
    this.sky.append(el);
    this.bands.set(key, { el, cell, dir, width });
  }
  #placeSky() {
    if (!this.p || !this.bands.size) return;
    const page = this.sky.getBoundingClientRect(), b = this.root.getBoundingClientRect(), unit = b.width / (this.p.w * U + 2 * EDGE);
    for (const { el, cell, dir, width } of this.bands.values()) {
      const [x, y] = at(this.p, cell).map((v) => (v + EDGE) * unit), w = width * unit, cx = b.left - page.left + x, cy = b.top - page.top + y;
      const [l, t, r, d] = dir === 0 ? [b.right - page.left, cy - w / 2, page.width, cy + w / 2] : dir === 1 ? [cx - w / 2, b.bottom - page.top, cx + w / 2, page.height] : dir === 2 ? [0, cy - w / 2, b.left - page.left, cy + w / 2] : [cx - w / 2, 0, cx + w / 2, b.top - page.top];
      el.style.cssText = `left:${l}px;top:${t}px;width:${Math.max(0, r - l)}px;height:${Math.max(0, d - t)}px;--d:${el.style.getPropertyValue('--d') || '0ms'}`;
    }
  }

  mark(cell) {
    if (cell === null) { this.layer.mark.innerHTML = ''; return; }
    const [x, y] = at(this.p, cell);
    this.layer.mark.innerHTML = `<rect class="hint" x="${x - 28}" y="${y - 28}" width="56" height="56" rx="8"/>`;
  }
  /** Fades a piece where it came from while it is being dragged. */
  hold(cell) { this.layer.pieces.querySelector('.held')?.classList.remove('held'); if (cell !== null) this.layer.pieces.querySelector(`[data-c="${cell}"]`)?.classList.add('held'); }
  focusBoard() { this.buttons[this.focus]?.focus({ preventScroll: true }); }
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
