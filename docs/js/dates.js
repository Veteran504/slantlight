/** Calendar days without time zones: a day is the text "2026-12-24", read from the player's own clock. */
export const FIRST_DAY = '2026-12-01';
const pad = (n) => String(n).padStart(2, '0');
export const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const utc = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && addDays(s, 0) === s;
export const addDays = (day, n) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
/** 1 for the first puzzle, 2 for the day after it, and so on. */
export const numberOf = (day) => Math.round((utc(day) - utc(FIRST_DAY)) / 864e5) + 1;
export const dayOf = (number) => addDays(FIRST_DAY, number - 1);
/** 0 Monday to 6 Sunday. */
export const weekday = (day) => (new Date(utc(day)).getUTCDay() + 6) % 7;
export const msToMidnight = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
