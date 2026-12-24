/** Small playable lessons. The first two open on a first visit, the others the first time their piece appears. */
const base = { w: 5, h: 5, walls: [], bolted: [], tray: { mirror: 0, half: 0 } };
const M = (cell, slant) => [cell, { type: 'mirror', slant }], H = (cell, slant) => [cell, { type: 'half', slant }];
export const LESSONS = [
  { id: 'mirror', title: 'Bring the light to the flower', say: 'Tap a square to put your mirror there. Tap the mirror to turn it.', done: 'The flower opens as soon as light touches it.',
    p: { ...base, walls: [1, 14, 21], windows: [{ cell: 10, dir: 0, light: 0 }], flowers: [{ cell: 3, light: 0 }], tray: { mirror: 1, half: 0 }, moves: 1, solutions: [{ placed: [M(13, 0)], turned: [] }] } },
  { id: 'bolted', title: 'Bolted mirrors only turn', say: 'The round one is bolted down. Tap it to turn it, then use your own mirror. Light goes on through an open flower.', done: 'Fewer moves are better. Turning a piece you just put down is free.',
    p: { ...base, walls: [7, 10, 23], windows: [{ cell: 1, dir: 1, light: 0 }], flowers: [{ cell: 18, light: 0 }, { cell: 4, light: 0 }], bolted: [{ cell: 16, type: 'mirror', slant: 0 }], tray: { mirror: 1, half: 0 }, moves: 2, solutions: [{ placed: [M(19, 0)], turned: [16] }] } },
  { id: 'half', title: 'New: the half-mirror', say: 'A half-mirror turns the light and also lets it through, so one beam becomes two. Pick a piece in the tray, then tap a square.', done: 'Two flowers from one beam. You will meet half-mirrors from Wednesday on.',
    p: { ...base, walls: [0, 8, 21], windows: [{ cell: 15, dir: 0, light: 0 }], flowers: [{ cell: 2, light: 0 }, { cell: 4, light: 0 }], tray: { mirror: 1, half: 1 }, moves: 2, solutions: [{ placed: [H(17, 0), M(19, 0)], turned: [] }] } },
  { id: 'moon', title: 'New: moonlight', say: 'The dashed beam is moonlight. Star-shaped flowers open only for the moon, round ones only for the sun. Mirrors turn both.', done: 'Sun and moon share the weekend puzzles.',
    p: { ...base, walls: [3, 20, 14], windows: [{ cell: 5, dir: 0, light: 0 }, { cell: 19, dir: 2, light: 1 }], flowers: [{ cell: 1, light: 1 }, { cell: 22, light: 0 }], tray: { mirror: 2, half: 0 }, moves: 2, solutions: [{ placed: [M(7, 1), M(16, 1)], turned: [] }] } },
];
/** The lessons a player should see before this puzzle. */
export const lessonsFor = (p, saw) => LESSONS.filter((l) => !saw(l.id) && (l.id === 'mirror' || l.id === 'bolted' || (l.id === 'half' && (p.tray.half || p.bolted.some((b) => b.type === 'half'))) || (l.id === 'moon' && p.windows.some((w) => w.light))));
