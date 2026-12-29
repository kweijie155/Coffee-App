// How a number changes in front of K: only the digits that are not the same any more
// roll on, like the wheels of a counter (src/ui/Rolling.tsx).

export interface Cell {
  was: string; now: string;
  nth: number | null; // the ones that roll, counted from the right. Null: it stands still
}
export interface Roll { cells: Cell[]; way: 1 | -1; last: number }

export function rolled(was: string, now: string): Roll | null {
  if (was === now) return null;
  const long = Math.max(was.length, now.length);
  // Lined up at the right, where the unit is.
  const [before, after] = [was, now].map((text) => [...Array<string>(long - text.length).fill(''), ...text]);
  const alike = before.every((c, i) => c === after[i] || (digit(c) && digit(after[i])));
  const pairs = alike ? before.map((c, i) => [c, after[i]]) : [[was, now]];
  const rolls = pairs.map(([a, b]) => a !== b);
  const cells = pairs.map(([a, b], i) => ({ was: a, now: b, nth: rolls[i] ? rolls.slice(i + 1).filter(Boolean).length : null }));
  return { cells, way: wayOf(was, now), last: rolls.filter(Boolean).length - 1 };
}

const digit = (c: string) => c === '' || /^\d$/.test(c);

// Up when the number is larger. In a range or a time the first part that changed says.
function wayOf(was: string, now: string): 1 | -1 {
  const [before, after] = [was, now].map((text) => (text.match(/\d+(\.\d+)?/g) ?? []).map(Number));
  const at = after.findIndex((n, i) => n !== before[i]);
  return after[at] < before[at] ? -1 : 1;
}

// Words with a sum in them, on its way up from nothing: every number as far as part, from
// 0 to 1. A ratio and a time of day are no sums, so they stay.
export function counted(text: string, part: number): string {
  if (/^\d+:|\d (am|pm)$/.test(text)) return text;
  return text.replace(/\d+(\.\d+)?/g, (n) => (Number(n) * part).toFixed(n.split('.')[1]?.length ?? 0));
}
