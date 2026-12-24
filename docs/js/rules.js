/** The rules of Slantlight: a board, the pieces on it and where the light goes. No display code.
 *
 *  A puzzle: { w, h, walls: [cell], windows: [{cell, dir, light}], flowers: [{cell, light}],
 *              bolted: [{cell, type, slant}], tray: {mirror, half}, moves, solutions }
 *  cell = y * w + x.  dir: 0 right, 1 down, 2 left, 3 up (the way the light travels).
 *  type: 'mirror' turns light; 'half' turns it and also lets it through.  slant: 0 is /, 1 is \.
 *        'louvre' (always bolted, only in practice) lets light pass along its slats: slant 0 left-right, 1 up-down.
 *  light: 0 sun, 1 moon.  Flowers only answer to their own light, and let all light pass.
 */
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const TURN = [[3, 2, 1, 0], [1, 0, 3, 2]];
export const turned = (dir, slant) => TURN[slant][dir];
/** Where light going `dir` leaves a piece. */
export const through = (type, slant, dir) => (type === 'louvre' ? (dir % 2 === slant ? [dir] : []) : type === 'half' ? [dir, turned(dir, slant)] : [turned(dir, slant)]);

export const ahead = (p, cell, dir) => {
  const x = (cell % p.w) + DX[dir], y = Math.floor(cell / p.w) + DY[dir];
  return x < 0 || y < 0 || x >= p.w || y >= p.h ? -1 : y * p.w + x;
};

/** Everything on the board: a Map of cell to {type, slant, bolted}. `turnedBolts` holds the cells of bolted pieces that were turned. */
export function board(p, placed = new Map(), turnedBolts = new Set()) {
  const m = new Map();
  for (const b of p.bolted) m.set(b.cell, { type: b.type, slant: turnedBolts.has(b.cell) ? 1 - b.slant : b.slant, bolted: true });
  for (const [cell, x] of placed) m.set(cell, { ...x, bolted: false });
  return m;
}

/** Follows the light. Returns the steps in the order the light reaches them, and the flowers that are lit.
 *  step: {cell, dir (in), out: [dir], light, at (squares travelled), from (index of the step before, or -1)} */
export function trace(p, pieces) {
  const walls = new Set(p.walls), flowers = new Map(p.flowers.map((l, i) => [l.cell, i]));
  const steps = [], seen = new Set(), lit = new Set();
  let front = p.windows.map((w) => ({ cell: w.cell, dir: w.dir, light: w.light, at: 0, from: -1 }));
  while (front.length) {
    const next = [];
    for (const b of front) {
      const key = b.cell * 8 + b.dir * 2 + b.light;
      if (walls.has(b.cell) || seen.has(key)) continue;
      seen.add(key);
      const piece = pieces.get(b.cell);
      const out = piece ? through(piece.type, piece.slant, b.dir) : [b.dir];
      const i = steps.push({ ...b, out }) - 1;
      const flower = flowers.get(b.cell);
      if (flower !== undefined && p.flowers[flower].light === b.light) lit.add(flower);
      for (const d of out) { const c = ahead(p, b.cell, d); if (c >= 0) next.push({ cell: c, dir: d, light: b.light, at: b.at + 1, from: i }); }
    }
    front = next;
  }
  return { steps, lit, solved: lit.size === p.flowers.length };
}

/** Squares where a piece may be put down. */
export const isOpen = (p, cell) => !p.walls.includes(cell) && !p.flowers.some((l) => l.cell === cell) && !p.bolted.some((b) => b.cell === cell);
export const movesUsed = (placed, turnedBolts) => placed.size + turnedBolts.size;
