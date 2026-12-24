// Reads recipes out of text: an answer in the app's own form, the brew guide on
// a bag, or a page K copied. A pure function, like label.ts. What counts as a
// dose, a ratio or a time is in conversion.json (plausible).
import { defaultRules, grinderIn, pyRound, type FoundRecipe, type Rules } from '../engine';
import { glossary } from './glossary';
import { labelledValues, mask } from './match';
import { findSteps, isStep, stepsOf, withTimes } from './pours';
import { labelAhead, labelsAlone, oneSpelling, quantities, sideBehind, within, withoutUnit, type Label, type Quantity } from './quantities';

export type ReadRecipe = Omit<FoundRecipe, 'id' | 'added_at'>;
type Kind = ReadRecipe['kind'];

const LONGEST = 300; // letters of a reason or a note
const LINK = /https?:\/\/[^\s<>"')\]]+/i;

// --- Lines -------------------------------------------------------------------------

// Without the marks of a chat or a web page.
const clean = (input: string): string[] =>
  oneSpelling(input)
    .replace(/\[([^\]\n]*)\]\((https?:[^)\s]+)\)/g, '$1 $2')
    .replace(/\*\*|__|`+/g, '')
    .replace(/\p{Extended_Pictographic}|\ufe0f|\u200d/gu, ' ')
    .split('\n')
    .map((l) => l.replace(/^(?:[\s>#|]|[-*+\u2022\u00b7\u25aa\u25e6]\s|\d{1,2}[.)]\s)+/, '').replace(/[\s|]+$/, ''))
    .filter((l) => /[\p{L}\d]/u.test(l));

// Sentences, and steps in the middle of a line, on lines of their own.
const START = '(?:pour|bloom|add|swirl|stir|open|close|release|let)';
const apart = (line: string): string[] =>
  (isStep(line) ? line.replace(/[.;]\s+(?=(?:total|brew|overall|draw ?down|finish|aim|target)\b[^.;]*\d:\d)/gi, '\n') : line.replace(/[.;]\s+(?=\p{Lu})/gu, '\n'))
    .replace(new RegExp(`[,.;]?\\s*(?:and\\s+)?(?:wait|steep)?\\s*(?:until|till)\\s+(\\d{1,2}:\\d{2})[,.;]?\\s+(?:then|and)\\s+(?=${START})`, 'gi'), '\n$1 ')
    .replace(new RegExp(`[,.;]?\\s+(?:and\\s+|then\\s+)*(?=(?:at\\s+)?\\d{1,2}:\\d{2}\\s*[-:|,.)]*\\s*${START})`, 'gi'), '\n')
    .split('\n');

const TYPE: Partial<Record<Label, Quantity['type']>> = { dose: 'mass', out: 'mass', ratio: 'ratio', temperature: 'temp', time: 'time' };

// "DOSE" on one line and "18 g" on another, in any order: the first label goes
// with the first value.
function paired(lines: string[], rules: Rules): string[] {
  const alone = lines.map((line) => {
    const labels = labelsAlone(line);
    if (labels.length) return { line, labels };
    const [q, more] = quantities(line, rules);
    return q && !more && line.slice(0, q.start).trim() === '' && line.slice(q.end).trim() === '' ? { line, type: q.type } : { line };
  });
  const out: string[] = [];
  for (let i = 0; i < alone.length; ) {
    let end = i;
    while (end < alone.length && (alone[end].labels || alone[end].type)) end++;
    const run = alone.slice(i, end);
    const [labels, values] = [run.filter((x) => x.labels), run.filter((x) => x.type)];
    if (labels.length > 0 && labels.length === values.length && labels.every((x, n) => x.labels!.some((l) => TYPE[l] === values[n].type))) {
      out.push(...labels.map((x, n) => `${x.line.replace(/\s*:$/, '')}: ${values[n].line}`));
      i = end;
    } else out.push(alone[i++].line);
  }
  return out;
}

// --- Which recipe a line belongs to --------------------------------------------------

const brewers = (rules: Rules) => rules.conv.brewers.flatMap((b) => b.names);
// Words that mean something else as well, so they only count after "Brewer:".
const NOT_ALONE = ['april', 'wave', 'flower', 'filter', 'pour over', 'dripper', 'batch', 'stagg'];
const loosely = (name: string) => name.replace(/ /g, '[^\\p{L}\\d]*');
const LEAD = "(?:(?:our|the|a|as|for|my|suggested|recommended|brewing|brew|recipe|guide|home|standard|basic|hario|roaster'?s?)\\s+)*";

function kindOf(text: string, rules: Rules, leading: boolean): Kind | null {
  const filter = ['filter', 'pour over', 'hand brew', 'hand drip', ...brewers(rules).filter((n) => !NOT_ALONE.includes(n))].map(loosely).join('|');
  const at = (words: string) => text.search(new RegExp(`${leading ? `^${LEAD}` : '(?<![\\p{L}\\d])'}(?:${words})(?![\\p{L}\\d])(?!\\s*-?\\s*(?:papers?|roast))`, 'iu'));
  const [espresso, brew] = [at('espresso'), at(filter)];
  return espresso < 0 && brew < 0 ? null : brew < 0 || (espresso >= 0 && espresso < brew) ? 'espresso' : 'filter';
}

// "ESPRESSO | FILTER" above rows of two values each.
function outOfColumns(lines: string[], rules: Rules): string[] {
  const head = lines.findIndex((l) => l.length < 40 && !/\d/.test(l) && /espresso/i.test(l) && kindOf(l.replace(/espresso/i, ''), rules, false) === 'filter');
  if (head < 0) return lines;
  const names = [['espresso', lines[head].search(/espresso/i)], ['filter', lines[head].replace(/espresso/i, (w) => ' '.repeat(w.length)).search(/[\p{L}]/u)]] as [Kind, number][];
  const columns = names.sort((a, b) => a[1] - b[1]).map(([kind]) => [kind as string]);
  let row = head + 1;
  for (; row < lines.length; row++) {
    const values = quantities(lines[row], rules);
    if (values.length !== 2 || values[0].type !== values[1].type) break;
    const label = lines[row].slice(0, values[0].start);
    values.forEach((q, i) => columns[i].push(label + lines[row].slice(q.start, q.end)));
  }
  return row === head + 1 ? lines : [...lines.slice(0, head), ...columns.flat(), ...lines.slice(row)];
}

interface Block {
  own: boolean; // in the app's own form, from "Recipe:" on
  kind: Kind | null;
  lines: string[];
}

// tops: names that stand above their recipe, and so start a new one
function blocksOf(lines: string[], tops: string[], rules: Rules): Block[] {
  const blocks: Block[] = [{ own: false, kind: null, lines: [] }];
  for (const line of lines) {
    const now = blocks.at(-1)!;
    const [, title] = line.match(/^recipe\s*\d*\s*[:-]\s*(.*)$/i) ?? [];
    if (title !== undefined) {
      blocks.push({ own: true, kind: kindOf(title, rules, false), lines: [] });
      continue;
    }
    const step = isStep(line, now.lines);
    const kind = step ? null : kindOf(line, rules, true);
    const another = kind !== null && now.kind !== null ? kind !== now.kind || (!now.own && readBlock(now, rules) !== null) : kind !== null && readBlock(now, rules) !== null;
    if (another || (!now.own && !step && (tops.includes(line) || strengthIn([line], rules)?.whole) && saysStrength(now, rules))) blocks.push({ own: false, kind, lines: [line] });
    else {
      now.kind ??= kind;
      now.lines.push(line);
    }
  }
  return blocks.reduce<Block[]>((all, b) => {
    const above = all.at(-1);
    if (above && !b.own && goTogether(above, b, rules)) above.lines.push(...b.lines);
    else all.push(b);
    return all;
  }, []);
}

const saysStrength = (b: Block, rules: Rules): boolean => strengthIn(findSteps(b.lines, rules).rest, rules)?.whole ?? false;

// "V60, medium-fine" below a recipe says more about it, and so do its pours.
// Two strengths, two lots of pours or two brewers are two recipes.
function goTogether(a: Block, b: Block, rules: Rules): boolean {
  const [one, other] = [readBlock(a, rules), readBlock(b, rules)];
  const [kind, below] = [one?.kind ?? a.kind, other?.kind ?? b.kind];
  if (below !== null && below !== kind) return false;
  if (!one || !other) return other === null;
  if (one.steps.length && other.steps.length) return false;
  if (saysStrength(b, rules)) return one.steps.length > 0 && !saysStrength(a, rules);
  return saysStrength(a, rules) && (!one.gear || !other.gear || one.gear === other.gear);
}

// --- One recipe ----------------------------------------------------------------------

interface Strength {
  dose: number | null;
  out: number | null;
  ratio: number | null;
  whole: boolean; // it says how strong
}

const middle = ({ low, high }: Pick<Quantity, 'low' | 'high'>) => pyRound((low + high) / 2, 2);

// Null when what goes in and what comes out can't be from one recipe.
function strengthIn(lines: string[], rules: Rules): Strength | null {
  const { espresso, filter } = rules.conv.plausible;
  const isDose = (g: number) => within(g, espresso.dose_g) || within(g, filter.dose_g);
  const isRatio = (r: number) => within(r, espresso.ratio) || within(r, filter.ratio);
  const masses = lines.flatMap((line) => {
    const all = quantities(line, rules).filter((q) => q.type === 'mass');
    const ahead = (q: Quantity) => (labelAhead(line, q.start, 'dose') ? 'dose' : labelAhead(line, q.start, 'out') ? 'out' : null);
    // In "Dose 18 g Yield 42 g" the words come first, in "18 g in 42 g out" last.
    const first = all.length > 0 && ahead(all[0]) !== null;
    const found = all.map((q) => ({ g: middle(q), side: first ? (ahead(q) ?? sideBehind(line, q.end)) : (sideBehind(line, q.end) ?? ahead(q)) }));
    // A pour is a part of the water, unless the line is all of the recipe.
    if (!/\b(?:pour(?!\s*-?\s*over)|bloom|swirl|stir)/i.test(line)) return found;
    const [dose, water] = [found.find((x) => x.side === 'dose'), found.find((x) => x.side === 'out')];
    return dose && water && within(water.g / dose.g, filter.ratio) ? [dose, water] : dose ? [dose] : [];
  });

  const unitless = (label: 'dose' | 'out') => lines.map((l) => withoutUnit(l, label)).find(Boolean) ?? null;
  const bare = { dose: unitless('dose'), out: unitless('out') };
  let dose = masses.find((x) => x.side === 'dose' && isDose(x.g))?.g ?? (bare.dose && isDose(bare.dose[0]) ? bare.dose[0] : null);
  let out = masses.find((x) => x.side === 'out')?.g ?? bare.out?.[0] ?? null;
  if (dose !== null && out !== null && !isRatio(out / dose)) return null;
  if (dose === null || out === null) {
    const pair = masses.findIndex((x, i) => {
      const next = masses[i + 1];
      return next && x.side !== 'out' && next.side !== 'dose' && (dose === null || x.g === dose) && (out === null || next.g === out) && isDose(x.g) && isRatio(next.g / x.g);
    });
    if (pair >= 0) [dose, out] = [masses[pair].g, masses[pair + 1].g];
    // "18 g, 110 g water" is a concentrate.
    else if (dose === null && out !== null && masses.some((x) => x.side === null && isDose(x.g) && x.g < out!)) return null;
  }
  const found = lines.flatMap((line) => quantities(line, rules)).find((q) => q.type === 'ratio');
  const ratio = found && (dose === null || out === null) ? middle(found) : null;
  if (ratio !== null) dose ??= masses.find((x) => x.side === null && isDose(x.g))?.g ?? null;
  return { dose, out, ratio, whole: ratio !== null || (dose !== null && out !== null) };
}

const FIELDS = { by: 'by|source|from|author', fit: 'for', why: 'why|reason', gear: 'brewer|dripper|machine|method|device|equipment', grinder: 'grinder', notes: 'notes?|tips?', url: 'link|url|website|page' };
const ABOVE = /^(?:recipe\s+by\b\s*:?|(?:by|author)\s*:)\s*(?=\S)/i; // the same name, outside the app's own form
const EMPTY = /^(?:-|n\/?a|none|unknown|\?|not (?:given|stated|specified|mentioned|known|said).*)\.?$/i;

function fitOf(text: string): ReadRecipe['fit'] {
  if (/\bsimilar\b/i.test(text)) return 'similar_coffee';
  if (/\b(?:method|any|every|general)\b/i.test(text)) return 'method';
  if (/\broasters?\b/i.test(text)) return 'this_roaster';
  return /\bcoffee\b/i.test(text) ? 'this_coffee' : null;
}

// Their grinder and how it was set: "Grind: 24 clicks", or the parts of a line
// about it. In "K-Ultra at 7.5", the setting says both.
function groundIn(text: string, field: string | undefined, rules: Rules): Pick<ReadRecipe, 'grinder' | 'grind'> {
  const { grind, grinder, dose, out, ratio, temperature, time } = glossary.recipe_labels;
  const labelled = (label: string[], other: string[]) => labelledValues(text, label, [other, dose, out, ratio, temperature, time].flat())[0]?.value;
  const named = (part: string | undefined, letters: number) => {
    const found = part === undefined ? null : grinderIn(part, rules);
    return found && found.letters >= letters ? found : null;
  };
  const inTable = labelled(grinder, grind);
  const theirs = field ?? (named(inTable, 0) ? inTable! : '');
  const how = labelled(grind, grinder);
  const parts = text.split(/[,;|\n]|\s\/\s/).map((p) => p.trim()).filter(Boolean);
  if (how) return { grinder: theirs || (named(how, 0) ? '' : (parts.map((p) => named(p, 4)?.name).find(Boolean) ?? '')), grind: how };

  const clicks = (part: string) => /\d\s*clicks?\b/i.test(part);
  if (clicks(theirs) || /\d/.test(named(theirs, 0)?.rest ?? '')) return { grinder: '', grind: theirs };
  for (const [i, part] of parts.entries()) {
    if (clicks(part)) return { grinder: theirs || (named(part, 0) ? '' : ((named(parts[i - 1], 0) ?? named(parts[i + 1], 0))?.name ?? '')), grind: part };
    const here = named(part, 3);
    if (here && /\d/.test(here.rest)) return { grinder: '', grind: part };
    if (here && /^(?:(?:at|on|setting|dial|number|no\.?|#)\s*)*\d{1,3}(?:\.\d+)*$/i.test(parts[i + 1] ?? '')) return { grinder: here.name, grind: parts[i + 1] };
  }
  return { grinder: theirs, grind: grindWordsIn(text) };
}

function grindWordsIn(text: string): string {
  const words = '(?:(?:very|extra|medium|coarse|fine)[\\s-]+)*(?:coarse|medium|fine)';
  return text.match(new RegExp(`\\b(${words})(?=\\s+(?:grind|ground)\\b)|\\b(?:grind|ground)\\s+(${words})\\b|\\b((?:very|extra|medium)[\\s-]+(?:coarse|fine))\\b`, 'i'))?.slice(1).find(Boolean) ?? '';
}

function readBlock(block: Block, rules: Rules): ReadRecipe | null {
  const { plausible } = rules.conv;
  const field: Partial<Record<keyof typeof FIELDS, string>> = {};
  const lines = block.lines.filter((line) => {
    const above = !block.own && ABOVE.test(line);
    const name = above ? 'by' : (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).find((k) => (block.own || k === 'gear' || k === 'grinder') && new RegExp(`^(?:${FIELDS[k]})\\s*:`, 'i').test(line));
    if (!name) return true;
    const value = line.replace(above ? ABOVE : /^[^:]*:\s*/, '').trim();
    if (!EMPTY.test(value)) field[name] ??= value.slice(0, LONGEST);
    return false;
  });
  const url = [field.url ?? '', ...block.lines].map((l) => l.match(LINK)?.[0].replace(/[.,;:!]+$/, '')).find(Boolean) ?? null;

  const { stamped, rest, over } = findSteps(lines.map((l) => l.replace(LINK, ' ')).flatMap(apart), rules);
  const strength = strengthIn(rest, rules);
  if (!strength) return null;
  const { dose, ratio } = strength;
  let { out } = strength;
  const text = rest.join('\n');

  // The ratio decides, then the pours, then the name above it.
  const r = ratio ?? (dose !== null && out !== null ? out / dose : null);
  const pours = stamped.filter((s) => /\d\s*(?:g|gr|grams?|ml)\b/i.test(s.words)).length > 0;
  const kind: Kind | null = r !== null ? (within(r, plausible.espresso.ratio) ? 'espresso' : within(r, plausible.filter.ratio) ? 'filter' : null) : pours ? 'filter' : (block.kind ?? kindOf(field.gear ?? '', rules, false));
  if (!kind || (dose !== null && !within(dose, plausible[kind].dose_g))) return null;

  const named = text.match(new RegExp(`(?<![\\p{L}\\d])(?:hario\\s+)?(?:${brewers(rules).filter((n) => !NOT_ALONE.includes(n)).map(loosely).join('|')})(?![\\p{L}\\d])`, 'iu'))?.[0];
  const gear = field.gear ?? (kind === 'filter' ? (named ?? '') : '');
  const fits = (g: number) => dose === null || within(g / dose, plausible.filter.ratio);
  const valved = rules.conv.brewers.some((b) => b.kind === 'switch' && b.names.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(gear)));
  const told = out ?? (dose !== null && ratio !== null ? dose * ratio : null);
  const steps = kind === 'filter' ? stepsOf(stamped, told, fits, valved, rules) : [];
  const poured = Math.max(0, ...steps.map((s) => s.to_g ?? 0));
  if (out === null && ratio === null && poured > 0 && fits(poured)) out = poured;

  const all = rest.flatMap((line) => quantities(line, rules).map((q) => ({ ...q, line })));
  const temp = [...all, ...stamped.flatMap((s) => quantities(s.words, rules))].find((q) => q.type === 'temp');
  const bareTemp = rest.map((l) => withoutUnit(l, 'temperature')).find((t) => t && within(t[0], plausible.temp_c));
  // The time of a part of it, such as a bloom, is not the whole time.
  const times = all.filter((q) => q.type === 'time' && within(q.low, plausible[kind].time_s) && within(q.high, plausible[kind].time_s));
  const isPart = (q: Quantity & { line: string }) =>
    /^\W*(?:bloom|\w*\s*pour\b(?!\s*-?\s*over))/i.test(q.line) || /infus|bloom|soak|\bwait\b|\brest|\bpause/i.test(`${q.line.slice(0, q.start).split(/[,;|/]/).at(-1)}${mask(q.line, 0, q.end).split(/[,;|/]/)[0]}`);
  const bareTime = rest.map((l) => withoutUnit(l, 'time')).find((t) => t && within(t[0], plausible[kind].time_s));
  const total = times.find((q) => labelAhead(q.line, q.start, 'time')) ?? times.find((q) => !isPart(q));
  const time = total ? [total.low, total.high] : (bareTime ?? (kind === 'filter' ? over : null));
  const lastPour = Math.max(0, ...steps.filter((s) => s.to_g !== null).map((s) => s.at_s));

  const { grinder, grind } = groundIn(text, field.grinder, rules);

  const known = [dose, out, ratio, temp ?? bareTemp, time, steps[1]].filter((x) => x !== null && x !== undefined).length;
  if (known < 2 || (!strength.whole && !block.kind && poured === 0)) return null;
  return {
    kind,
    by: field.by ?? '',
    url,
    fit: field.fit ? fitOf(field.fit) : null,
    why: field.why ?? '',
    dose_g: dose,
    out_g: out,
    ratio,
    temp_c: temp ? pyRound((temp.low + temp.high) / 2, 1) : bareTemp ? pyRound((bareTemp[0] + bareTemp[1]) / 2, 1) : null,
    time_s: time && time[0] <= time[1] && time[1] > lastPour ? [Math.round(time[0]), Math.round(time[1])] : null,
    from_first_drip: kind === 'espresso' && /\b(?:from|after|since)\s+(?:the\s+)?first\s+(?:drip|drop)/i.test(text),
    gear,
    grinder,
    grind: grind.slice(0, LONGEST).replace(EMPTY, ''),
    steps,
    notes: field.notes ?? (kind === 'espresso' ? stamped.map((s) => s.line).join('. ').slice(0, LONGEST) : ''),
  };
}

export function parseRecipes(input: string, rules: Rules = defaultRules): ReadRecipe[] {
  const lines = outOfColumns(paired(withTimes(clean(input)), rules), rules).flatMap((line) => (/^(?:why|notes?|tips?)\s*:/i.test(line) || ABOVE.test(line) ? [line] : apart(line)));
  // One name above them all is for all of them. With more names, each is above its
  // own recipe when the first is, or else when it is on top of a paragraph.
  const names = lines.filter((l) => ABOVE.test(l));
  const first = lines.slice(0, lines.findIndex((l) => quantities(l, rules).length > 0)).find((l) => ABOVE.test(l));
  const by = names.length === 1 && first ? first.replace(ABOVE, '').trim() : '';
  const tops = names.length > 1 && first ? names : input.split(/\n\s*\n/).flatMap((p) => clean(p).slice(0, -1).slice(0, 1).filter((l) => ABOVE.test(l)));
  return blocksOf(lines, tops, rules).flatMap((b) => {
    const recipe = readBlock(b, rules);
    return recipe ? { ...recipe, by: recipe.by || (b.own || EMPTY.test(by) ? '' : by.slice(0, LONGEST)) } : [];
  });
}
