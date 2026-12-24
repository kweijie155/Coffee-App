// Finding words in label text: whole words only, longest first.

export interface Hit {
  word: string; // the glossary word
  start: number;
  end: number;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LATIN = '[\\p{Script=Latin}\\p{M}\\p{N}]';
const KATAKANA = '[\\u30A1-\\u30FA\\u30FC]';

// Chinese, Japanese kanji and Thai don't put spaces between words, so those
// match anywhere. Katakana words must not be part of a longer katakana word
// ("high" inside "highland"), unless what follows is a context word such as the
// katakana for "roast".
function pattern(word: string, katakanaContext: string[]): RegExp {
  const body = escape(word).replace(/\s+/g, '\\s+');
  if (new RegExp(`^${KATAKANA}+$`, 'u').test(word)) {
    // The context word itself is usually the end of a longer word.
    if (katakanaContext.includes(word)) return new RegExp(body, 'gu');
    const ctx = katakanaContext.map(escape).join('|') || '(?!)';
    return new RegExp(`(?<!${KATAKANA})${body}(?:(?=${ctx})|(?!${KATAKANA}))`, 'gu');
  }
  const before = new RegExp(`^${LATIN}`, 'u').test(word) ? `(?<!${LATIN})` : '';
  const after = new RegExp(`${LATIN}$`, 'u').test(word) ? `(?!${LATIN})` : '';
  return new RegExp(`${before}${body}${after}`, 'giu');
}

// Every place any of the words appears. Where two overlap, the longer one wins,
// so "medium-dark" is not also "medium" and "dark".
export function findWords(text: string, words: string[], katakanaContext: string[] = []): Hit[] {
  const hits: Hit[] = [];
  for (const word of [...new Set(words)].sort((a, b) => b.length - a.length)) {
    for (const m of text.matchAll(pattern(word, katakanaContext))) {
      const start = m.index;
      const end = start + m[0].length;
      if (!hits.some((h) => start < h.end && h.start < end)) hits.push({ word, start, end });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

// Characters between two hits; 0 when they touch or overlap.
export function gap(a: Hit, b: Hit): number {
  return Math.max(0, b.start - a.end, a.start - b.end);
}

// Blank out a stretch of text, keeping every position the same.
export function mask(text: string, start: number, end: number): string {
  return text.slice(0, start) + text.slice(start, end).replace(/[^\n]/g, ' ') + text.slice(end);
}

export interface Labelled {
  value: string;
  start: number; // where the value starts
  end: number;
}

// Labels that only count with a colon after them end in one ("r:", "coffee:").
export const withColon = (labels: string[]) => labels.map((l) => l.replace(/:?$/, ':'));

// "Process: Washed" under an empty "Variety:" is no variety.
export const startsWithLabel = (value: string, labels: string[]) =>
  findWords(value, labels.map((l) => l.replace(/:$/, ''))).some((h) => h.start === 0 && /^\s*[:\uff1a]/.test(value.slice(h.end)));

// "Label: value", "Label value" at the start of a line, or a label alone with
// its value on the next line. stopAt lists other labels that end the value,
// except inside a notLabels phrase: "roasted almond" isn't a roast date.
export function labelledValues(text: string, labels: string[], stopAt: string[], wholeLine = false, notLabels: string[] = []): Labelled[] {
  const out: Labelled[] = [];
  const bare = labels.map((l) => l.replace(/:$/, ''));
  const colonOnly = (list: string[]) => new Set(list.filter((l) => l.endsWith(':')).map((l) => l.slice(0, -1)));
  const needsColon = colonOnly(labels);
  const stopNeedsColon = colonOnly(stopAt);
  for (const hit of findWords(text, bare)) {
    const lineStart = text.lastIndexOf('\n', hit.start - 1) + 1;
    const lineEnd = text.indexOf('\n', hit.end) < 0 ? text.length : text.indexOf('\n', hit.end);
    const rest = text.slice(hit.end, lineEnd);
    const colon = rest.match(/^\s*[:：]\s*/);
    const atLineStart = text.slice(lineStart, hit.start).trim() === '';
    if (!colon && (needsColon.has(hit.word) || !atLineStart)) continue;
    let start = hit.end + (colon ? colon[0].length : (rest.match(/^\s*(?:[-|]\s*)?/)?.[0].length ?? 0));
    let end = lineEnd;
    if (text.slice(start, end).trim() === '') {
      // The value may be on the next line that has any text.
      const next = text.slice(lineEnd).match(/^\s*\n\s*([^\n]+)/);
      if (!next) continue;
      start = lineEnd + next[0].length - next[1].length;
      end = lineEnd + next[0].length;
    } else if (wholeLine) {
      // A list that ends in a comma carries on to the next line.
      while (/,\s*$/.test(text.slice(start, end)) && end < text.length) {
        const nl = text.indexOf('\n', end + 1);
        end = nl < 0 ? text.length : nl;
      }
    }
    const value = text.slice(start, end);
    const phrases = findWords(value, notLabels);
    const stops = findWords(value, stopAt.map((l) => l.replace(/:$/, ''))).filter(
      (h) => h.start > 0 && !(stopNeedsColon.has(h.word) && !/^\s*:/.test(value.slice(h.end))) && !phrases.some((p) => h.start >= p.start && h.end <= p.end),
    );
    const separator = wholeLine ? -1 : value.search(/\s*[|•·]|\t|\s{3,}/);
    const cut = Math.min(stops[0]?.start ?? value.length, separator > 0 ? separator : value.length);
    const trimmed = value.slice(0, cut).trimEnd().replace(/[,;]$/, '');
    if (trimmed) out.push({ value: trimmed, start, end: start + trimmed.length });
  }
  return out;
}

// The rest of the line after a label, wherever the label is. Only for dates,
// where "Roasted 20/11/2026 Best before 20/05/2027" is common.
export function restOfLine(text: string, labels: string[], stopAt: string[]): Labelled[] {
  return findWords(text, labels.filter((l) => !l.endsWith(':'))).map((h) => {
    const line = text.slice(h.end).split('\n')[0];
    const stop = findWords(line, stopAt.map((l) => l.replace(/:$/, '')))[0];
    const raw = line.slice(0, stop?.start ?? line.length);
    const start = h.end + (raw.length - raw.trimStart().length);
    return { value: raw.trim(), start, end: start + raw.trim().length };
  });
}
