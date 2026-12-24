/** Puzzles as short text, for the file of ready-made puzzles. */
const nums = (s) => (s ? s.split(',').map(Number) : []);
const items = (s) => (s ? s.split(',').map((x) => x.split('.').map(Number)) : []);
const TYPES = ['mirror', 'half', 'louvre'];
export const encode = (p) => [
  p.w, p.walls.join(), p.windows.map((w) => [w.cell, w.dir, w.light].join('.')).join(), p.flowers.map((l) => [l.cell, l.light].join('.')).join(),
  p.bolted.map((b) => [b.cell, TYPES.indexOf(b.type), b.slant].join('.')).join(), [p.tray.mirror, p.tray.half].join(), p.moves,
  p.solutions.map((s) => `${s.placed.map(([c, x]) => [c, TYPES.indexOf(x.type), x.slant].join('.')).join()}+${s.turned.join()}`).join('/'),
].join(';');
export function decode(text) {
  const [w, walls, windows, flowers, bolted, tray, moves, solutions] = text.split(';'), [mirror, half] = nums(tray);
  return {
    w: Number(w), h: Number(w), walls: nums(walls), windows: items(windows).map(([cell, dir, light]) => ({ cell, dir, light })),
    flowers: items(flowers).map(([cell, light]) => ({ cell, light })), bolted: items(bolted).map(([cell, t, slant]) => ({ cell, type: TYPES[t], slant })),
    tray: { mirror, half }, moves: Number(moves),
    solutions: solutions.split('/').map((s) => { const [a, b] = s.split('+'); return { placed: items(a).map(([c, t, slant]) => [c, { type: TYPES[t], slant }]), turned: nums(b) }; }),
  };
}
