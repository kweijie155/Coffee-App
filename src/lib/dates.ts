// Calendar dates as "YYYY-MM-DD" strings in the phone's own time zone. A roast
// date is a day on a calendar, not a moment, so nothing here uses UTC clocks.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');

export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The day a number of days before or after one.
export function addDays(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * 86_400_000).toISOString().slice(0, 10);
}

// The date as text, or null if there is no such day (31 February).
export function makeDate(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000; // milliseconds in a day
}

// Whole days from one date to another. Counting calendar days this way can't be
// thrown off by the time of day.
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// What a day is called in a list: the closer it is, the fewer words it needs.
export function dayName(iso: string, today: string): string {
  const ago = daysBetween(iso, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const name = `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
  return iso.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${y}`;
}

export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// "3 Dec" for a moment, on the phone's own calendar.
export const dayOf = (iso: string): string => shortDate(localDate(new Date(iso)));
