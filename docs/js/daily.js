/** The puzzle of a day: from the ready-made file, or made on the spot when the file has run out. */
import PUZZLES from './puzzles.js';
import { decode } from './codec.js';
import { numberOf } from './dates.js';
export const READY = PUZZLES.length;
export async function puzzleOf(day) {
  const n = numberOf(day);
  if (n < 1) throw new RangeError('before the first puzzle');
  if (n <= READY) return decode(PUZZLES[n - 1]);
  const { candidates } = await import('./generator.js');
  return candidates(day)[0].p;
}
