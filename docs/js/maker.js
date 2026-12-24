/** Makes practice puzzles away from the page, so that a slow phone never freezes. */
import { encode } from './codec.js';
import { practice } from './generator.js';
addEventListener('message', ({ data: { level, seed } }) => { let code = null; try { code = encode(practice(level, seed)); } catch { /* the page says so */ } postMessage({ level, seed, code }); });
