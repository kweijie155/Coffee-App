// The reader finds pieces of text, each with the four corners around it. This
// puts them in the order a person reads: a table row by row, two columns one
// after the other, and the biggest letters as the coffee's name.
import { glossary, type Glossary } from '../parser/glossary';
import { parseLabel } from '../parser/label';
import { findWords } from '../parser/match';
import { nameCase } from '../parser/names';
import { originWords } from '../parser/places';
import { tidy } from './tidy';

export type Point = [number, number];
export interface Piece {
  text: string;
  score: number;
  box: [Point, Point, Point, Point]; // clockwise from the top left
}
export interface Line {
  text: string;
  height: number; // of its letters, in pixels
}
interface Placed {
  text: string;
  left: number;
  right: number;
  middle: number;
  height: number;
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// How far the photo is turned: the slope most of the text agrees on. Short
// pieces say little about it, so the longer ones count more.
function tilt(pieces: Piece[]): number {
  const slopes = pieces.flatMap(({ box: [a, b] }) => {
    const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return Array<number>(Math.max(1, Math.round(width / 50))).fill(Math.atan2(b[1] - a[1], b[0] - a[0]));
  });
  return median(slopes);
}

function place(pieces: Piece[]): Placed[] {
  const angle = tilt(pieces);
  const [sin, cos] = [Math.sin(-angle), Math.cos(-angle)];
  return pieces.map(({ text, box }) => {
    const [tl, tr, br, bl] = box.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
    return { text: text.replace(/\s+/g, ' ').trim(), left: (tl[0] + bl[0]) / 2, right: (tr[0] + br[0]) / 2, middle: (tl[1] + tr[1] + br[1] + bl[1]) / 4, height: (Math.hypot(bl[0] - tl[0], bl[1] - tl[1]) + Math.hypot(br[0] - tr[0], br[1] - tr[1])) / 2 };
  });
}

// Pieces at the same height are one row, from left to right. Pieces that nearly
// touch are one piece.
function toRows(placed: Placed[]): Placed[][] {
  const rows: Placed[][] = [];
  for (const p of [...placed].sort((a, b) => a.middle - b.middle)) {
    const row = rows.at(-1);
    const next = row && [...row].sort((a, b) => Math.abs(a.left - p.left) - Math.abs(b.left - p.left))[0];
    if (row && next && Math.abs(next.middle - p.middle) < 0.5 * Math.min(next.height, p.height)) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => {
    const out: Placed[] = [];
    for (const p of row.sort((a, b) => a.left - b.left)) {
      const last = out.at(-1);
      if (last && p.left - last.right < Math.max(last.height, p.height)) out[out.length - 1] = { ...last, text: `${last.text} ${p.text}`, right: p.right, height: Math.max(last.height, p.height) };
      else out.push(p);
    }
    return out;
  });
}

// Rows under each other whose pieces start at the same places.
function blockFrom(rows: Placed[][], first: number): { rows: Placed[][]; columns: number[] } {
  const columns = rows[first].map((p) => p.left);
  const block = [rows[first]];
  for (let i = first + 1; i < rows.length; i++) {
    const row = rows[i];
    const letter = median(row.map((p) => p.height));
    const step = row[0].middle - rows[i - 1][0].middle;
    const usual = i - first > 1 ? rows[i - 1][0].middle - rows[i - 2][0].middle : 3 * letter;
    const fits = row.every((p) => {
      const at = columns.findIndex((c) => Math.abs(c - p.left) < 1.5 * letter);
      return at >= 0 && p.right < (columns[at + 1] ?? Infinity);
    });
    if (!fits || step > 1.6 * usual) break;
    block.push(row);
  }
  return { rows: block, columns };
}

const digits = (text: string) => /\d/.test(text);

export function toLines(pieces: Piece[], g: Glossary = glossary): Line[] {
  if (pieces.length === 0) return [];
  const { note: _, tag: __, ...recipe } = g.recipe_labels;
  const labels = new Set([...Object.values(g.field_labels), ...Object.values(recipe)].flat().map((l) => l.replace(/:$/, '')));
  const isLabel = (text: string) => labels.has(tidy(text.normalize('NFKC'), g).toLowerCase().replace(/\s*:$/, ''));
  // "ORIGIN | Kenya" and "DOSE | 18 g", but not "ORIGIN | PROCESS" above their values.
  const isTableRow = ([left, right]: Placed[]) => right !== undefined && !isLabel(right.text) && (isLabel(left.text) || (!digits(left.text) && digits(right.text)));
  const joined = (row: Placed[]): Line => ({
    text: row.map((p, i) => (i === 0 ? p.text : (/[:：]$/.test(row[i - 1].text) ? ' ' : i === 1 && isTableRow(row) ? ': ' : '    ') + p.text)).join(''),
    height: Math.max(...row.map((p) => p.height)),
  });

  const rows = toRows(place(pieces));
  const lines: Line[] = [];
  for (let i = 0; i < rows.length; ) {
    if (rows[i].length === 1) {
      lines.push(joined(rows[i++]));
      continue;
    }
    const block = blockFrom(rows, i);
    const wide = block.rows.filter((r) => r.length > 1);
    const columnOf = (p: Placed) => block.columns.findIndex((c) => Math.abs(c - p.left) === Math.min(...block.columns.map((x) => Math.abs(x - p.left))));
    if (wide.length > 1 && wide.filter(isTableRow).length <= wide.length / 2) {
      block.columns.forEach((_, c) => block.rows.forEach((r) => r.filter((p) => columnOf(p) === c).forEach((p) => lines.push(joined([p])))));
    } else {
      for (const row of block.rows) {
        // The rest of a value that didn't fit on its row.
        if (row.length === 1 && columnOf(row[0]) > 0) lines.at(-1)!.text += ` ${row[0].text}`;
        else lines.push(joined(row));
      }
    }
    i += block.rows.length;
  }
  return lines.map((l) => ({ ...l, text: tidy(l.text, g) }));
}

// The biggest letters on the bag that can be a name, on one line or on a few of
// the same size. Null when nothing stands out.
function biggest(lines: Line[], g: Glossary): string | null {
  const rules = g.matching_rules;
  const roaster = parseLabel(lines.map((l) => l.text).join('\n'), { today: '9999-12-31' }, g).fields.roaster?.evidence.toLowerCase() ?? '';
  const facts = [
    ...Object.values(g.roast_words).filter(Array.isArray).flat(), ...rules.roast_context_words, ...Object.values(g.process).flat(), ...Object.values(g.field_labels).flat().map((l) => l.replace(/:$/, '')),
    ...g.names.ordinary_words, ...g.names.roaster_words, ...g.names.roaster_words_last, ...originWords(g).keys(),
  ];
  const isName = ({ text }: Line) => {
    if (roaster.includes(text.toLowerCase()) || text.includes(':')) return false;
    const rest = findWords(text, facts).reduceRight((t, h) => t.slice(0, h.start) + t.slice(h.end), text).replace(/\d+\s*\p{L}{0,2}(?!\p{L})/gu, '');
    return (rest.match(/\p{L}/gu)?.length ?? 0) >= 2;
  };
  // The size of the small print, which even a front with four lines has.
  const usual = lines.map((l) => l.height).sort((a, b) => a - b)[Math.floor((lines.length - 1) / 3)];
  const name = lines.filter((l) => l.height >= 1.4 * usual && isName(l)).sort((a, b) => b.height - a.height)[0];
  if (!name) return null;
  const alike = (l: Line | undefined) => l !== undefined && l.height >= 0.75 * name.height && isName(l);
  let [from, to] = [lines.indexOf(name), lines.indexOf(name)];
  while (alike(lines[from - 1])) from--;
  while (alike(lines[to + 1])) to++;
  return lines.slice(from, to + 1).map((l) => nameCase(l.text.replace(/\s+/g, ' '))).join(' ');
}

// What goes in "Text on the bag". A guessed name comes first, marked (?). For
// the other side of the bag, before is what the first side gave.
export function labelText(pieces: Piece[], before = '', g: Glossary = glossary): string {
  const lines = toLines(pieces, g);
  const text = lines.map((l) => l.text).join('\n');
  const named = parseLabel(`${before}\n${text}`, { today: '9999-12-31' }, g).fields.coffee_name;
  const name = named || lines.length < 2 ? null : biggest(lines, g);
  return [before, name && `Coffee: ${name} (?)`, text].filter(Boolean).join('\n');
}
