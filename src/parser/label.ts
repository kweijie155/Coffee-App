// Reads bean fields out of pasted label text (SPEC 5.3, 08). A pure function:
// the form decides what to do with the result, and nothing is saved here.
import type { Process, RoastClass } from '../engine';
import { longDate } from '../lib/dates';
import { readDates, roastDateProblem } from './date';
import { BLEND, glossary, originAltitudes, type Glossary, type Market } from './glossary';
import { findWords, gap, labelledValues, mask, restOfLine, type Hit } from './match';

export interface Parsed<T> {
  value: T;
  confidence: number;
  evidence: string; // the words on the label
}

export interface ParsedFields {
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

export function parseLabel(
  input: string,
  opts: { today: string; market?: Market },
  g: Glossary = glossary,
): ParsedLabel {
  const rules = g.matching_rules;
  const conf = g.paste_confidence;
  const near = rules.context_window_chars;
  const labels = g.field_labels;
  const allLabels = Object.values(labels).flat();
  // One form for full-width digits and accents typed as separate characters.
  const original = input.normalize('NFKC').replace(/\r\n?/g, '\n');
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

  let text = original;

  // Tasting notes come out first: "honey" or "cinnamon" in them is a flavour.
  const notes = labelledValues(text, labels.tasting_notes, allLabels.filter((l) => !labels.tasting_notes.includes(l)), true);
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
  const roastContexts = findWords(text, rules.roast_context_words, rules.roast_context_words);
  const roastHits = findWords(text, [...roastWords.keys(), ...katakana.keys()], rules.roast_context_words).filter((h) => {
    if (h.word !== 'cinnamon') return true;
    const next = new RegExp(`^\\s+${rules.cinnamon_roast_requires_next_word}\\b`, 'i');
    return next.test(text.slice(h.end));
  });
  const roastField = labelledValues(text, labels.roast_level, allLabels)
    .map((v) => inside(v, roastHits)[0])
    .find(Boolean);
  // A kanji word beats a katakana one when both are printed.
  const kanjiFirst = (hits: Hit[]) => (hits.some((h) => roastWords.has(h.word)) ? hits.filter((h) => roastWords.has(h.word)) : hits);
  const clearRoast = roastHits.find((h) => rules.no_context_needed.roast.includes(h.word));
  const roastHit = roastField && roastWords.has(roastField.word)
    ? roastField
    : (closest(kanjiFirst(roastHits), roastContexts) ?? clearRoast ?? roastField);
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
            : conf.near_context_word,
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
  const pick = (hits: Hit[]) => hits.find((h) => processWords.get(h.word) === 'experimental') ?? hits[0];
  const processHits = findWords(text, [...processWords.keys()]);
  const processContexts = findWords(text, labels.process);
  const honeyContexts = findWords(text, rules.honey_process_requires);
  const processField = labelledValues(text, labels.process, allLabels)
    .map((v) => pick(inside(v, processHits)))
    .find(Boolean);
  const isPlainHoney = (h: Hit) => /^(honey|miel|mật ong)$/.test(h.word);
  const sameLine = (a: Hit, b: Hit) => !text.slice(Math.min(a.start, b.start), Math.max(a.end, b.end)).includes('\n');
  const inContext = processHits.filter((h) =>
    isPlainHoney(h)
      ? honeyContexts.some((c) => gap(h, c) <= 1 && sameLine(h, c))
      : closest([h], processContexts) !== undefined,
  );
  const clearProcess = processHits.filter((h) => rules.no_context_needed.process.includes(h.word));
  const processHit = processField ?? pick(inContext) ?? pick(clearProcess);
  if (processHit) {
    fields.process = {
      value: processWords.get(processHit.word)!,
      confidence:
        processHit === processField ? conf.labelled_field : inContext.includes(processHit) ? conf.near_context_word : conf.found_in_text,
      evidence: quote(processHit.start, processHit.end),
    };
  }
  for (const h of processHits) {
    if (h !== processHit && !inContext.includes(h) && !clearProcess.includes(h)) {
      ignore(`"${quote(h.start, h.end)}": no process word next to it`);
    }
  }

  // Roast date: only next to a roast-date label, never from best before.
  const today = opts.today;
  const bestBefore =
    labelledValues(datesText, labels.best_before, labels.roast_date)[0] ??
    restOfLine(datesText, labels.best_before, labels.roast_date).find((v) => /\d/.test(v.value));
  if (bestBefore) {
    fields.best_before = { value: bestBefore.value, confidence: conf.labelled_field, evidence: quote(bestBefore.start, bestBefore.end) };
  }
  const dateValues = [
    ...labelledValues(datesText, labels.roast_date, labels.best_before).map((v) => v.value),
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

  // Origin. "Indonesia (Sumatra)" is found by "Sumatra", or by "Indonesia" when
  // that leaves only one entry.
  const origins = Object.keys(originAltitudes(g)).map((name) => {
    const [, country, detail] = name.match(/^(.*?)(?: \((.*)\))?$/)!;
    return { name, country, detail };
  });
  const found = new Map<string, string>(); // origin -> evidence
  const unclear = new Map<string, string>(); // country -> evidence
  for (const o of origins) {
    const detail = o.detail && !g.species_flags[o.detail as 'robusta'] && o.detail !== 'arabica' ? findWords(text, [o.detail])[0] : undefined;
    const country = findWords(text, [o.country])[0];
    if (detail) found.set(o.name, quote(detail.start, detail.end));
    else if (country) {
      const same = origins.filter((x) => x.country === o.country);
      const evidence = quote(country.start, country.end);
      const bySpecies = same.filter((x) => x.detail && species.has(x.detail));
      if (same.length === 1) found.set(o.name, evidence);
      else if (bySpecies.length === 1) found.set(bySpecies[0].name, evidence);
      else unclear.set(o.country, evidence);
    }
  }
  for (const [country, evidence] of unclear) {
    if (![...found.keys()].some((name) => name.startsWith(country))) ignore(`"${evidence}": pick which kind in the Origin list`);
  }
  if (found.size) {
    const value = found.size === 1 ? [...found.keys()][0] : BLEND;
    fields.origin = { value, confidence: conf.found_in_text, evidence: [...found.values()].join(', ') };
  }

  const variety = labelledValues(text, labels.variety, allLabels)[0];
  if (variety) fields.variety = { value: variety.value, confidence: conf.labelled_field, evidence: quote(variety.start, variety.end) };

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
  if (uses.size) {
    const value = uses.size === 1 ? [...uses.keys()][0] : 'omni';
    fields.intended_use = { value, confidence: conf.near_context_word, evidence: [...uses.values()].join(', ') };
  }

  // Bag weight: the first weight big enough to be a bag, but not brewing water.
  for (const m of text.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(kg|grams?|gr?)(?![\p{L}\d])(?!\s*(?:of\s+)?water)/giu)) {
    const grams = Number(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'kg' ? 1000 : 1);
    if (grams < rules.bag_weight_min_g) continue;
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
