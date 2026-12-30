// Reads bean fields out of pasted label text (SPEC 5.3, 08). A pure function:
// the form decides what to do with the result, and nothing is saved here.
import { defaultRules, type Process, type RoastClass } from '../engine';
import { longDate, MONTHS } from '../lib/dates';
import { unmarked } from './chat';
import { readDates, roastDateProblem } from './date';
import { BLEND, glossary, saysNothing, type Glossary, type Market } from './glossary';
import { findWords, gap, labelledValues, mask, restOfLine, startsWithLabel, type Hit } from './match';
import { readNames, type Name } from './names';
import { readOrigins, readRegion } from './places';
import { isStep } from './pours';
import { labelAhead, oneSpelling, quantities } from './quantities';
import { parseRecipes } from './recipe';
import { recipeLine, recipeText } from './recipeText';
import { findVarieties } from './variety';

export interface Parsed<T> {
  value: T;
  confidence: number;
  evidence: string; // the words on the label
}

export interface ParsedFields {
  roaster?: Parsed<string>;
  coffee_name?: Parsed<string>;
  region?: Parsed<string>;
  producer?: Parsed<string>;
  roast_class?: Parsed<RoastClass> & { guessing: boolean };
  process?: Parsed<Process>;
  roast_date?: Parsed<string>;
  altitude?: Parsed<{ min: number; max: number }>;
  origin?: Parsed<string>;
  variety?: Parsed<string>;
  decaf?: Parsed<boolean>;
  species?: Parsed<string[]>;
  intended_use?: Parsed<string>;
  agtron?: Parsed<number>;
  tasting_notes?: Parsed<string>;
  weight_g?: Parsed<number>;
  best_before?: Parsed<string>;
  roaster_recipe?: Parsed<string>; // in the app's own form (recipeText.ts)
}

export interface DateChoice {
  evidence: string;
  confidence: number;
  options: { iso: string; label: string }[];
}

export interface ParsedLabel {
  fields: ParsedFields;
  dateChoice: DateChoice | null; // day and month could be either way round
  dateProblem: string | null; // a roast date was found but can't be right
  ignored: string[];
  warnings: string[];
}

// Between two roast levels on a printed scale: marks, spaces, digits, and the
// letters a scanned circle or tick can turn into.
const SCALE_GAP = /^(?:[\s\p{P}\p{S}\p{N}]|\b(?:roast|to|or|and|o|x)\b)*$/iu;
const WEIGHT = /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(kg|grams?|gr?|\u516c?\u514b)(?![\p{L}\d])(?!\s*(?:of\s+)?water)/giu;
const STARTS_A_DATE = new RegExp(`^[\\s:.,-]*(?:\\d|(?:${MONTHS.map((m) => m.slice(0, 3)).join('|')}))`, 'i');

// A recipe in the app's own form. It has labels of its own: "Coffee: 15 g".
const OWN_RECIPE = /^[^\p{L}\d\n]*recipe[^\p{L}\n]*(?:filter|espresso)[^\p{L}\d\n]*$(?:\n[^\p{L}\d\n]*(?:(?:by|link|for|why|brewer|machine|coffee|water|out|ratio|temperature|grinder|grind|time|notes)[^\p{L}\d\n]*:|\d{1,2}:\d{2}(?!\d)).*)*/gimu;

// "| Process | Washed |", as long as before, so that places in the text stay right.
const ROW = /^[^\S\n]*\|[^\S\n]*\p{L}[^|\n]*\|[^|\n]+\|[^\S\n]*$/gmu;
const outOfRow = (row: string) => row.replace(/\|/g, (_, at: number) => (at === row.indexOf('|') || at === row.lastIndexOf('|') ? ' ' : ':'));

type Options = { today: string; market?: Market };

// "Process: Washed (?)": the photo reader, or a chat app, wasn't sure of that line.
const UNSURE = /\s*\(\?\)/g;

export function parseLabel(input: string, opts: Options, g: Glossary = glossary): ParsedLabel {
  // One form for full-width digits and accents typed as separate characters.
  const text = unmarked(input.normalize('NFKC').replace(/\r\n?/g, '\n'));
  const label = readLabel(text.replace(UNSURE, ''), opts, g);
  const { unsure } = g.paste_confidence;
  const lines = text.split('\n');
  const isUnsure = (line: string) => line.search(UNSURE) >= 0;
  if (!lines.some(isUnsure)) return label;
  // What another line says as well isn't in doubt.
  const rest = readLabel(lines.filter((l) => !isUnsure(l)).join('\n'), opts, g);
  const same = (a: Parsed<unknown> | undefined, b: Parsed<unknown> | undefined) => a !== undefined && JSON.stringify(a.value) === JSON.stringify(b?.value);
  for (const line of lines.filter(isUnsure)) {
    const { fields, dateChoice } = readLabel(line.replace(UNSURE, ''), opts, g);
    for (const name of Object.keys(fields) as (keyof ParsedFields)[]) {
      const field = label.fields[name];
      if (!field || !same(field, fields[name]) || same(field, rest.fields[name])) continue;
      field.confidence = Math.min(field.confidence, unsure);
      if (name === 'roast_class') label.fields.roast_class!.guessing = true;
    }
    if (dateChoice && dateChoice.evidence === label.dateChoice?.evidence) label.dateChoice.confidence = unsure;
  }
  // A recipe takes more than one line.
  const { roaster_recipe: recipe } = label.fields;
  if (recipe && !same(recipe, rest.fields.roaster_recipe)) recipe.confidence = unsure;
  return label;
}

function readLabel(original: string, opts: Options, g: Glossary): ParsedLabel {
  const rules = g.matching_rules;
  const conf = g.paste_confidence;
  const near = rules.context_window_chars;
  const labels = g.field_labels;
  const allLabels = Object.values(labels).flat();
  const quote = (start: number, end: number) => original.slice(start, end).replace(/\s+/g, ' ').trim();

  const fields: ParsedFields = {};
  const ignored: string[] = [];
  const warnings: string[] = [];
  let dateChoice: DateChoice | null = null;
  let dateProblem: string | null = null;
  const ignore = (line: string) => {
    if (!ignored.includes(line)) ignored.push(line);
  };

  const roastWords = new Map<string, RoastClass>();
  for (const table of [g.roast_words, g.roast_words_zh_additions]) {
    for (const [roast, words] of Object.entries(table)) {
      if (Array.isArray(words)) for (const w of words) roastWords.set(w, roast as RoastClass);
    }
  }
  const katakana = new Map<string, RoastClass>();
  for (const [word, roast] of Object.entries(g.roast_words_ja_katakana)) {
    if (/^[^a-z]/i.test(word)) katakana.set(word, roast as RoastClass);
  }
  const processWords = new Map<string, Process>();
  for (const [process, words] of Object.entries(g.process)) {
    if (process !== 'decaf_methods') for (const w of words) processWords.set(w, process as Process);
  }

  let text = original.replace(OWN_RECIPE, (recipe) => recipe.replace(/[^\n]/g, ' ')).replace(ROW, outOfRow);
  const recipes = parseRecipes(original);
  if (recipes.length) fields.roaster_recipe = { value: recipes.map(recipeText).join('\n\n'), confidence: conf.found_in_text, evidence: recipes.map(recipeLine).join('; ') };

  // Tasting notes come out first: "honey" or "cinnamon" in them is a flavour.
  // An empty line can get the next label as its value, and "not printed" is none.
  const isAnswer = ({ value }: { value: string }) => !saysNothing(value, g) && !startsWithLabel(value, allLabels);
  const notes = labelledValues(text, labels.tasting_notes, allLabels.filter((l) => !labels.tasting_notes.includes(l)), true, rules.stoplist_phrases).filter(isAnswer);
  for (const n of notes) {
    fields.tasting_notes ??= {
      value: n.value.replace(/\s+/g, ' ').replace(/^of\s+/i, ''),
      confidence: conf.labelled_field,
      evidence: quote(n.start, n.end),
    };
    text = mask(text, n.start, n.end);
  }

  // Then the phrases that only look like coffee words ("cool, dark place"), and
  // flavours printed without a label ("dark chocolate").
  const watched: [string, string[]][] = [
    ['a roast level', [...roastWords.keys()]],
    ['a process', [...processWords.keys()]],
    ['a decaf method', rules.require_nearby_for_decaf.tokens],
    ['an intended use', Object.values(g.intended_use_hint).flatMap((h) => h.words)],
  ];
  for (const hit of findWords(text, rules.stoplist_phrases)) {
    const phrase = quote(hit.start, hit.end);
    for (const [what, words] of watched) {
      for (const w of findWords(phrase, words)) ignore(`"${phrase.slice(w.start, w.end)}" in "${phrase}": not ${what}`);
    }
    text = mask(text, hit.start, hit.end);
  }
  const flavours = Object.values(g.tasting_note_priors).filter(Array.isArray).flat().filter((w) => w.includes(' '));
  for (const hit of findWords(text, flavours)) text = mask(text, hit.start, hit.end);

  // "Roasted in Vietnam" names the roaster's city, not the coffee's origin or
  // roast level. Dates after it still count, so they are read from datesText.
  const datesText = text;
  const named = (n: Name): Parsed<string> => ({ value: n.value, confidence: conf[n.how], evidence: quote(n.start, n.end) });
  const { roaster, coffee_name, producer } = readNames(text, g);
  if (roaster) fields.roaster = named(roaster);
  if (coffee_name) fields.coffee_name = named(coffee_name);
  if (producer) fields.producer = named(producer);
  // "Dark Side Coffee Roasters" says nothing about the roast level.
  if (roaster) text = mask(text, roaster.start, roaster.end);
  for (const hit of findWords(text, rules.not_origin_after)) {
    const rest = text.slice(hit.end).match(/^[^\n\d]*/)?.[0].length ?? 0;
    text = mask(text, hit.end, hit.end + rest);
  }

  const inside = (value: { start: number; end: number }, hits: Hit[]) =>
    hits.filter((h) => h.start >= value.start && h.end <= value.end);
  const closest = (hits: Hit[], contexts: Hit[]) =>
    hits
      .map((h) => ({ h, d: Math.min(...contexts.map((c) => gap(h, c))) }))
      .filter((x) => x.d <= near)
      .sort((a, b) => a.d - b.d)[0]?.h;

  // Roast level: the Agtron number first, then words.
  const agtron = text.match(/agtron\s*[:#]?\s*#?\s*(\d{2,3})(?:\s*\/\s*\d{2,3})?/i);
  if (agtron?.index !== undefined) {
    const number = Number(agtron[1]);
    const evidence = quote(agtron.index, agtron.index + agtron[0].length);
    const band = Object.entries(g.agtron_bands_whole_bean).find(
      ([, range]) => Array.isArray(range) && number >= Number(range[0]) && number <= Number(range[1]),
    );
    if (band) {
      fields.agtron = { value: number, confidence: conf.labelled_field, evidence };
      fields.roast_class = { value: band[0] as RoastClass, confidence: conf.labelled_field, evidence, guessing: false };
    }
  }
  let roastText = text;
  // "Keep away from heat, light and moisture": storage advice runs to the end of
  // the sentence, or of the line unless it clearly carries on.
  for (const hit of findWords(text, rules.not_roast_after)) {
    const advice = /^(?:[^\n.;!]|(?<=(?:,|&|\band|\bor)[^\S\n]*)\n|\n(?=[^\S\n]*(?:and\b|or\b|&)))*/i;
    const end = hit.end + (text.slice(hit.end).match(advice)?.[0].length ?? 0);
    for (const w of findWords(text.slice(hit.end, end), [...roastWords.keys()])) {
      ignore(`"${quote(hit.end + w.start, hit.end + w.end)}" in "${quote(hit.start, end)}": not a roast level`);
    }
    roastText = mask(roastText, hit.start, end);
  }
  // "Roasted on 20/11/2026" is about the date, so it doesn't make a "light"
  // nearby a roast level. "Medium roasted" does.
  for (const hit of findWords(text, labels.roast_date.filter((l) => !l.endsWith(':')))) {
    if (!rules.roast_context_words.includes(hit.word) || STARTS_A_DATE.test(text.slice(hit.end))) roastText = mask(roastText, hit.start, hit.end);
  }
  const roastContexts = findWords(roastText, rules.roast_context_words, rules.roast_context_words);
  // A kanji word beats a katakana one when both are printed.
  const kanjiFirst = (hits: Hit[]) => (hits.some((h) => roastWords.has(h.word)) ? hits.filter((h) => roastWords.has(h.word)) : hits);
  let roastHits = findWords(roastText, [...roastWords.keys(), ...katakana.keys()], rules.roast_context_words).filter((h) => {
    if (h.word !== 'cinnamon') return true;
    const next = new RegExp(`^\\s+${rules.cinnamon_roast_requires_next_word}\\b`, 'i');
    return next.test(roastText.slice(h.end));
  });
  // A printed scale ("Light | Medium | Dark") or a range ("medium to dark") says
  // nothing certain, so K picks. "Light roast, dark cherry" is not a scale,
  // because another word follows "dark".
  const runs: Hit[][] = [];
  for (const h of roastHits) {
    const run = runs.at(-1);
    if (run && SCALE_GAP.test(roastText.slice(run.at(-1)!.end, h.start))) run.push(h);
    else runs.push([h]);
  }
  for (const run of runs) {
    const levels = new Set(kanjiFirst(run).map((h) => roastWords.get(h.word) ?? katakana.get(h.word)));
    const [start, end] = [run[0].start, run.at(-1)!.end];
    const joined = run.some((h, i) => i > 0 && /\b(?:to|or|and)\b/i.test(roastText.slice(run[i - 1].end, h.start)));
    const wordFollows = /^[^\S\n]*(?!roast)\p{L}/iu.test(roastText.slice(end));
    if (levels.size >= 3 || (levels.size === 2 && (joined || !wordFollows))) {
      roastHits = roastHits.filter((h) => !run.includes(h));
      ignore(`"${quote(start, end)}": names more than one roast level`);
    }
  }
  const roastField = labelledValues(roastText, labels.roast_level, allLabels)
    .map((v) => inside(v, roastHits)[0])
    .find(Boolean);
  const clearRoast = roastHits.find((h) => rules.no_context_needed.roast.includes(h.word));
  // "250 g - light", or a line that just says "Light".
  const lineOf = (h: Hit) => [roastText.lastIndexOf('\n', h.start - 1) + 1, `${roastText}\n`.indexOf('\n', h.end)];
  const aloneRoast = roastHits.find((h) => {
    const [start, end] = lineOf(h);
    const rest = (roastText.slice(start, h.start) + roastText.slice(h.end, end)).replace(WEIGHT, '');
    const before = roastText.slice(0, start).trimEnd().split('\n').at(-1)!;
    return rules.roast_alone.words.includes(h.word) && !/\p{L}/u.test(rest) && findWords(before, rules.roast_alone.not_after).length === 0;
  });
  const roastHit = roastField && roastWords.has(roastField.word)
    ? roastField
    : (closest(kanjiFirst(roastHits), roastContexts) ?? clearRoast ?? roastField ?? aloneRoast);
  if (roastHit && !fields.roast_class) {
    const guess = katakana.get(roastHit.word);
    fields.roast_class = {
      value: guess ?? roastWords.get(roastHit.word)!,
      confidence: guess
        ? g.roast_words_ja_katakana.confidence
        : roastHit === roastField
          ? conf.labelled_field
          : roastHit === clearRoast
            ? conf.found_in_text
            : closest([roastHit], roastContexts)
              ? conf.near_context_word
              : conf.alone,
      evidence: quote(roastHit.start, roastHit.end),
      guessing: guess !== undefined,
    };
  }
  for (const h of roastHits) {
    if (h !== roastHit && !closest([h], roastContexts) && !rules.no_context_needed.roast.includes(h.word)) {
      ignore(`"${quote(h.start, h.end)}": no roast word next to it`);
    }
  }

  // Process. An experimental step (anaerobic, co-ferment...) decides the recipe
  // even when "washed" or "natural" is printed next to it.
  // Two that disagree are left for K to pick, whichever is printed first.
  const processOf = (h: Hit) => processWords.get(h.word)!;
  const isExperimental = (h: Hit) => processOf(h) === 'experimental';
  const processHits = findWords(text, [...processWords.keys()]);
  const processContexts = findWords(text, labels.process);
  const honeyContexts = findWords(text, rules.honey_process_requires);
  const isPlainHoney = (h: Hit) => /^(honey|miel|mật ong)$/.test(h.word);
  const sameLine = (a: Hit, b: Hit) => !text.slice(Math.min(a.start, b.start), Math.max(a.end, b.end)).includes('\n');
  const inContext = processHits.filter((h) =>
    isPlainHoney(h)
      ? honeyContexts.some((c) => gap(h, c) <= 1 && sameLine(h, c))
      : closest([h], processContexts) !== undefined,
  );
  const clearProcess = processHits.filter((h) => rules.no_context_needed.process.includes(h.word) && !inContext.includes(h));
  const labelled = labelledValues(text, labels.process, allLabels).flatMap((v) =>
    findWords(v.value, [...processWords.keys()]).map((h) => ({ ...h, start: v.start + h.start, end: v.start + h.end })),
  );
  // Washed coffees are sun dried too, so that only counts when it stands alone.
  const isDrying = (h: Hit) => rules.drying_not_process.words.includes(h.word);
  const onlyDrying = [...labelled, ...inContext, ...clearProcess].every(isDrying);
  const counts = (h: Hit) => onlyDrying || !isDrying(h);
  const fromLine = labelled.filter(counts);
  const printed = fromLine.length > 0 ? fromLine : [...inContext, ...clearProcess].filter(counts);
  const processHit = printed.find(isExperimental) ?? printed[0];
  let other: Hit | undefined;
  if (processHit) {
    const disagrees = isExperimental(processHit) ? undefined : printed.find((h) => processOf(h) !== processOf(processHit));
    // An experimental step printed away from the process could be about another
    // coffee. The process is filled in then, but K should look.
    other = disagrees ?? (isExperimental(processHit) ? undefined : processHits.find(isExperimental));
    if (!disagrees) {
      fields.process = {
        value: processOf(processHit),
        confidence: fromLine.length > 0 ? conf.labelled_field : inContext.includes(processHit) ? conf.near_context_word : conf.found_in_text,
        evidence: quote(processHit.start, processHit.end),
      };
    }
    if (other) {
      const [a, b] = [processHit, other].map((h) => quote(h.start, h.end));
      warnings.push(`The label names more than one process: "${a}" and "${b}". Make sure the right one is chosen below.`);
    }
  }
  const used = [...labelled, ...inContext, ...clearProcess, ...(other ? [other] : [])];
  for (const h of processHits) {
    if (!used.some((u) => h.start < u.end && u.start < h.end)) ignore(`"${quote(h.start, h.end)}": no process word next to it`);
  }

  // Roast date: only next to a roast-date label, never from best before.
  const today = opts.today;
  // A label with nothing after it can have the next label as its "value".
  const isNotLabel = (others: string[]) => (v: { value: string }) => findWords(v.value, others.map((l) => l.replace(/:$/, '')))[0]?.start !== 0;
  const bestBefore =
    labelledValues(datesText, labels.best_before, labels.roast_date).filter((v) => isAnswer(v) && !/^\p{L}[\p{L} ]*:/u.test(v.value)).find(isNotLabel(labels.roast_date)) ??
    restOfLine(datesText, labels.best_before, labels.roast_date).find((v) => /\d/.test(v.value));
  if (bestBefore) {
    fields.best_before = { value: bestBefore.value, confidence: conf.labelled_field, evidence: quote(bestBefore.start, bestBefore.end) };
  }
  const dateValues = [
    ...labelledValues(datesText, labels.roast_date, labels.best_before).filter(isNotLabel(labels.best_before)).map((v) => v.value),
    ...restOfLine(datesText, labels.roast_date, labels.best_before).map((v) => v.value),
  ];
  for (const value of dateValues) {
    const readings = readDates(value, today, opts.market, g);
    if (readings.length === 0) continue;
    const possible = readings.filter((r) => roastDateProblem(r.iso, today, g) === null);
    if (possible.length === 0) {
      dateProblem ??= `Found "${readings[0].text}" as the roast date, but ${roastDateProblem(readings[0].iso, today, g)}`;
      continue;
    }
    const [first] = possible;
    if (possible.length > 1) {
      dateChoice = {
        evidence: first.text,
        confidence: conf.labelled_field,
        options: possible.map((r) => ({ iso: r.iso, label: longDate(r.iso) })),
      };
    } else {
      fields.roast_date = {
        value: first.iso,
        confidence: first.yearAssumed ? conf.found_in_text : conf.labelled_field,
        evidence: first.yearAssumed ? `${first.text} (no year printed)` : first.text,
      };
    }
    dateProblem = null;
    break;
  }
  // No label for it, or one that wasn't read right: the only full date that can
  // be a roast date, away from best before.
  if (!fields.roast_date && !dateChoice && !dateProblem) {
    const others = [...labelledValues(datesText, labels.best_before, labels.roast_date), ...restOfLine(datesText, labels.best_before, labels.roast_date)];
    const possible = others
      .reduce((t, v) => mask(t, v.start, v.end), datesText)
      .split('\n')
      .flatMap((line) => {
        const dates = [];
        for (let rest = line; ; ) {
          const readings = readDates(rest, today, opts.market, g);
          if (readings.length === 0) return dates;
          dates.push(readings.filter((r) => !r.yearAssumed && roastDateProblem(r.iso, today, g) === null));
          rest = rest.replace(readings[0].text, ' ');
        }
      })
      .filter((readings) => readings.length > 0);
    if (possible.length === 1) {
      const [readings] = possible;
      if (readings.length > 1) dateChoice = { evidence: readings[0].text, confidence: conf.alone, options: readings.map((r) => ({ iso: r.iso, label: longDate(r.iso) })) };
      else fields.roast_date = { value: readings[0].iso, confidence: conf.alone, evidence: readings[0].text };
    }
  }

  // Altitude, in metres or feet, with or without a label.
  const NUM = '\\d{1,2}[,.]\\d{3}|\\d{3,4}';
  const UNIT = "m\\.?\\s?a\\.?s\\.?l\\.?|metres|meters|feet|ft|m";
  const altitude = new RegExp(
    `(?<![\\d.,])(${NUM})\\s*(?:(?:${UNIT})?\\s*(?:-|\\u2013|\\u2014|~|\\u301c|to)\\s*(${NUM}))?\\s*(${UNIT})?(?![\\p{Script=Latin}\\d])`,
    'giu',
  );
  const altitudeFields = labelledValues(text, labels.altitude, allLabels.filter((l) => !labels.altitude.includes(l)));
  for (const m of text.matchAll(altitude)) {
    const [whole, a, b, unit] = m;
    const labelled = altitudeFields.some((f) => m.index >= f.start && m.index < f.end);
    // A bare "m" could be anything unless the number looks like an altitude.
    const clearUnit = unit !== undefined && (unit.toLowerCase() !== 'm' || a.replace(/\D/g, '').length === 4);
    if (!labelled && !clearUnit) continue;
    const metres = (s: string) => Math.round(Number(s.replace(/[,.]/, '')) * (/^f/i.test(unit ?? '') ? 0.3048 : 1));
    const [lo, hi] = [metres(a), metres(b ?? a)].sort((x, y) => x - y);
    fields.altitude = {
      value: { min: lo, max: hi },
      confidence: labelled ? conf.labelled_field : conf.near_context_word,
      evidence: quote(m.index, m.index + whole.length),
    };
    break;
  }

  // Species before origin, because "Vietnam" needs it.
  const species = new Set<string>();
  const speciesEvidence: string[] = [];
  for (const [name, words] of [['arabica', ['arabica', 'arabika']], ...Object.entries(g.species_flags)] as [string, string[] | string][]) {
    if (!Array.isArray(words)) continue;
    const hit = findWords(text, words)[0];
    if (!hit) continue;
    species.add(name);
    speciesEvidence.push(quote(hit.start, hit.end));
  }
  if (species.size) {
    fields.species = { value: [...species], confidence: conf.found_in_text, evidence: speciesEvidence.join(', ') };
  }

  // Variety before origin, because "Java" and others name both.
  const varieties = labelledValues(text, labels.variety, allLabels).filter(isAnswer);
  if (varieties.length) {
    const [{ value, start, end }] = varieties;
    fields.variety = { value, confidence: conf.labelled_field, evidence: quote(start, end) };
  } else {
    const { names, hits } = findVarieties(text, g);
    if (names.length) fields.variety = { value: names.join(', '), confidence: conf.found_in_text, evidence: hits.map((h) => quote(h.start, h.end)).join(', ') };
  }
  const originText = varieties.reduce((t, v) => mask(t, v.start, v.end), text);

  // Origin and region.
  const { found, unclear } = readOrigins(originText, species, g);
  for (const hit of unclear.values()) ignore(`"${quote(hit.start, hit.end)}": pick which kind in the Origin list`);
  if (found.size) {
    const value = found.size === 1 ? [...found.keys()][0] : BLEND;
    fields.origin = { value, confidence: conf.found_in_text, evidence: [...found.values()].map((h) => quote(h.start, h.end)).join(', ') };
  }
  const region = found.size > 1 ? undefined : readRegion(originText, g);
  if (region) fields.region = named(region);

  // Decaf: "EA", "CO2" and "sugarcane" need the word decaf nearby.
  const { tokens, needs_one_of } = rules.require_nearby_for_decaf;
  const decafContexts = findWords(text, needs_one_of);
  for (const h of findWords(text, g.process.decaf_methods)) {
    if (tokens.includes(h.word) && !closest([h], decafContexts)) {
      ignore(`"${quote(h.start, h.end)}": the word decaf is not next to it`);
    } else {
      fields.decaf ??= { value: true, confidence: conf.found_in_text, evidence: quote(h.start, h.end) };
    }
  }

  // Intended use, only next to a roast word ("filter roast"). Omni is clear alone.
  const uses = new Map<string, string>();
  for (const [use, { words }] of Object.entries(g.intended_use_hint)) {
    const hits = findWords(text, words);
    const hit = use === 'omni' ? hits[0] : closest(hits, roastContexts);
    if (hit) uses.set(use, quote(hit.start, hit.end));
  }
  let useHow = conf.near_context_word;
  for (const v of labelledValues(text, labels.intended_use, allLabels)) {
    useHow = conf.labelled_field;
    for (const [use, { words }] of Object.entries(g.intended_use_hint)) if (findWords(v.value, words).length > 0) uses.set(use, quote(v.start, v.end));
  }
  if (uses.size) {
    const value = uses.size === 1 ? [...uses.keys()][0] : 'omni';
    fields.intended_use = { value, confidence: useHow, evidence: [...new Set(uses.values())].join(', ') };
  }

  // Bag weight: the first weight big enough to be a bag, but not brewing water.
  const toBrew = (at: number, weight: string) => {
    const line = oneSpelling(text.slice(text.lastIndexOf('\n', at) + 1).split('\n')[0]);
    return isStep(line) || quantities(line, defaultRules).length > 1 || labelAhead(line, line.indexOf(weight), 'out');
  };
  for (const m of text.matchAll(WEIGHT)) {
    const grams = Number(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'kg' ? 1000 : 1);
    if (grams < rules.bag_weight_min_g || (recipes.length > 0 && toBrew(m.index, m[0]))) continue;
    fields.weight_g = { value: grams, confidence: conf.found_in_text, evidence: m[0] };
    break;
  }

  const kopi = g.special_cases.nanyang_kopi_roast;
  const kopiHit = findWords(text, [...kopi.words, ...g.species_flags.liberica]).find((h) => kopi.words.includes(h.word));
  if (kopiHit) {
    warnings.push(
      `"${quote(kopiHit.start, kopiHit.end)}" can mean beans roasted with sugar or margarine. That coating may gum up your burrs, and these recipes don't fit such beans.`,
    );
  }

  return { fields, dateChoice, dateProblem, ignored, warnings };
}
