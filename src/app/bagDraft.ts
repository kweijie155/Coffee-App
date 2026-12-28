// The bean form's state and rules, without any React: filling fields from a
// pasted label, the typical altitude for an origin, checks, and saving.
import type { Process, RoastClass } from '../engine';
import { localDate } from '../lib/dates';
import { roastDateProblem } from '../parser/date';
import { glossary, originAltitudes, speciesForOrigin, type Market } from '../parser/glossary';
import { bareName } from '../parser/names';
import { joinVarieties, splitVarieties } from '../parser/variety';
import type { ParsedLabel } from '../parser/label';
import type { Bag, Bean, LabelEvidence, Roaster } from '../storage/types';
import { readNumber } from './numbers';

// Every field as the form holds it. Numbers stay text until they are checked.
export interface BagDraft {
  roaster_name: string;
  market: Market;
  coffee_name: string;
  origin: string;
  altitude_min: string;
  altitude_max: string;
  altitude_defaulted: boolean;
  roast_class: RoastClass | '';
  guessing: boolean;
  process: Process | '';
  roast_date: string;
  decaf: boolean;
  species: string[];
  tasting_notes: string;
  weight_g: string;
  region: string;
  producer: string;
  variety: string[]; // from the list
  variety_other: string; // typed, when it isn't in the list
  agtron: string;
  intended_use: string;
  roaster_recipe: string;
  best_before: string;
  notes: string;
}
export type DraftField = keyof BagDraft;

export interface FormState {
  draft: BagDraft;
  typed: DraftField[]; // fields K filled in, which a pasted label must not change
  fromLabel: Partial<Record<DraftField, LabelEvidence>>;
}

export const emptyDraft: BagDraft = {
  roaster_name: '', market: 'SG', coffee_name: '', origin: '', altitude_min: '', altitude_max: '', altitude_defaulted: false,
  roast_class: '', guessing: false, process: '', roast_date: '', decaf: false, species: ['arabica'], tasting_notes: '', weight_g: '',
  region: '', producer: '', variety: [], variety_other: '', agtron: '', intended_use: '', roaster_recipe: '', best_before: '', notes: '',
};
export const emptyForm: FormState = { draft: emptyDraft, typed: [], fromLabel: {} };

// What picking an origin fills in: its typical altitude, unless there already
// is a real one, and its species.
function withOrigin(state: FormState, origin: string): BagDraft {
  const d = { ...state.draft, origin };
  if (d.altitude_defaulted || (d.altitude_min === '' && d.altitude_max === '')) {
    const typical = originAltitudes()[origin];
    d.altitude_min = typical ? String(typical[0]) : '';
    d.altitude_max = typical ? String(typical[1]) : '';
    d.altitude_defaulted = typical !== undefined;
  }
  if (!state.typed.includes('species') && !state.fromLabel.species) {
    d.species = speciesForOrigin(origin) ?? ['arabica'];
  }
  return d;
}

// K changed a field.
export function typeField<K extends DraftField>(state: FormState, field: K, value: BagDraft[K]): FormState {
  const fromLabel = { ...state.fromLabel };
  delete fromLabel[field];
  let draft: BagDraft = { ...state.draft, [field]: value };
  if (field === 'origin') draft = withOrigin(state, value as string);
  if (field === 'altitude_min' || field === 'altitude_max') {
    draft.altitude_defaulted = false;
    delete fromLabel.altitude_min;
    delete fromLabel.altitude_max;
  }
  // An emptied field counts as untouched, so a label may fill it.
  const typed = state.typed.filter((f) => f !== field);
  if (value !== '' && !(field === 'variety' && draft.variety.length === 0)) typed.push(field);
  return { draft, typed, fromLabel };
}

// The form without anything a label filled in, for when another one is read.
export const typedOnly = (state: FormState): FormState => state.typed.reduce((s, field) => typeField(s, field, state.draft[field]), emptyForm);

// The roaster K has already, also when a label writes the name differently.
export function knownRoaster<R extends Pick<Roaster, 'name'>>(name: string, roasters: R[]): R | undefined {
  const bare = bareName(name, glossary);
  return roasters.find((r) => r.name.toLowerCase() === name.trim().toLowerCase()) ?? (bare ? roasters.find((r) => bareName(r.name, glossary) === bare) : undefined);
}

// Fill in what the label says, except where K has typed something. A roaster or a
// coffee K already has is no guess any more.
export function applyLabel(state: FormState, { fields }: ParsedLabel, roasters: Pick<Roaster, 'id' | 'name'>[] = [], beans: Pick<Bean, 'coffee_name' | 'roaster_id'>[] = []): FormState {
  const typed = (f: DraftField) => state.typed.includes(f);
  let next: FormState = { ...state, draft: { ...state.draft }, fromLabel: { ...state.fromLabel } };
  const fill = <K extends DraftField>(field: K, value: BagDraft[K], from: LabelEvidence) => {
    if (typed(field)) return;
    next.draft[field] = value;
    next.fromLabel[field] = { confidence: from.confidence, evidence: from.evidence };
  };
  const sure = (from: LabelEvidence, known: boolean) => (known ? { ...from, confidence: Math.max(from.confidence, glossary.paste_confidence.labelled_field) } : from);
  const roaster = knownRoaster(typed('roaster_name') ? state.draft.roaster_name : (fields.roaster?.value ?? ''), roasters);
  if (fields.roaster) fill('roaster_name', roaster?.name ?? fields.roaster.value, sure(fields.roaster, roaster !== undefined));
  if (fields.coffee_name) {
    const name = fields.coffee_name.value;
    fill('coffee_name', name, sure(fields.coffee_name, roaster !== undefined && beans.some((b) => b.roaster_id === roaster.id && b.coffee_name.toLowerCase() === name.toLowerCase())));
  }
  if (fields.region) fill('region', fields.region.value, fields.region);
  if (fields.producer) fill('producer', fields.producer.value, fields.producer);
  if (fields.species) fill('species', fields.species.value, fields.species);
  if (fields.altitude && !typed('altitude_min') && !typed('altitude_max')) {
    fill('altitude_min', String(fields.altitude.value.min), fields.altitude);
    fill('altitude_max', String(fields.altitude.value.max), fields.altitude);
    next.draft.altitude_defaulted = false;
  }
  if (fields.origin && !typed('origin')) {
    next = { ...next, draft: withOrigin(next, fields.origin.value) };
    fill('origin', fields.origin.value, fields.origin);
  }
  if (fields.roast_class && !typed('roast_class')) {
    fill('roast_class', fields.roast_class.value, fields.roast_class);
    if (!typed('guessing')) next.draft.guessing = fields.roast_class.guessing;
  }
  if (fields.process) fill('process', fields.process.value, fields.process);
  if (fields.roast_date) fill('roast_date', fields.roast_date.value, fields.roast_date);
  if (fields.decaf) fill('decaf', fields.decaf.value, fields.decaf);
  if (fields.tasting_notes) fill('tasting_notes', fields.tasting_notes.value, fields.tasting_notes);
  if (fields.weight_g) fill('weight_g', String(fields.weight_g.value), fields.weight_g);
  if (fields.variety && !typed('variety') && !typed('variety_other')) {
    const { known, other } = splitVarieties(fields.variety.value);
    fill('variety', known, fields.variety);
    next.draft.variety_other = other;
  }
  if (fields.agtron) fill('agtron', String(fields.agtron.value), fields.agtron);
  if (fields.intended_use) fill('intended_use', fields.intended_use.value, fields.intended_use);
  if (fields.best_before) fill('best_before', fields.best_before.value, fields.best_before);
  if (fields.roaster_recipe) fill('roaster_recipe', fields.roaster_recipe.value, fields.roaster_recipe);
  return next;
}

// K took a photo of the beans. Only a guess, so not for a level that is known, and a
// label that is read later still says better.
export function guessFromBeans(state: FormState, level: RoastClass): FormState {
  if (state.draft.roast_class && !state.draft.guessing) return state;
  const { roast_class: _guess, ...fromLabel } = state.fromLabel;
  return { draft: { ...state.draft, roast_class: level, guessing: true }, typed: state.typed.filter((f) => f !== 'roast_class' && f !== 'guessing'), fromLabel };
}

// The app read this, but isn't sure of it.
export const toCheck = ({ fromLabel }: FormState, field: DraftField): boolean => (fromLabel[field]?.confidence ?? 1) <= glossary.paste_confidence.check_at_or_below;

// What a recipe can't do without, and isn't in the form yet.
export function stillNeeded(d: BagDraft): string[] {
  return ([['roast_class', 'roast level'], ['process', 'process'], ['roast_date', 'roast date']] as const).filter(([field]) => !d[field]).map(([, name]) => name);
}

export type DraftProblems = Partial<Record<DraftField, string>>;

export function checkDraft(d: BagDraft, today: string, original?: BagDraft): DraftProblems {
  const p: DraftProblems = {};
  if (!d.roast_class) p.roast_class = 'Pick a roast level. If the bag doesn\'t say, pick your best guess and tick "I\'m guessing".';
  if (!d.process) p.process = 'Pick a process.';
  if (!d.roast_date) p.roast_date = 'Enter the roast date.';
  // An old bag may be edited later, so only a date K has changed is checked.
  else if (d.roast_date !== original?.roast_date) p.roast_date = roastDateProblem(d.roast_date, today) ?? undefined;
  if (d.species.length === 0) p.species = 'Pick at least one species.';
  const number = (field: 'altitude_min' | 'altitude_max' | 'weight_g' | 'agtron', message: string) => {
    const n = readNumber(d[field]);
    if (n !== null && !(n > 0)) p[field] = message;
  };
  number('altitude_min', 'Enter metres, for example 1800.');
  number('altitude_max', 'Enter metres, for example 2100.');
  number('weight_g', 'Enter grams, for example 250.');
  number('agtron', 'Enter a number, for example 65.');
  const [min, max] = [readNumber(d.altitude_min), readNumber(d.altitude_max)];
  if (!p.altitude_min && !p.altitude_max && min !== null && max !== null && min > max) {
    p.altitude_max = 'The highest altitude is below the lowest.';
  }
  for (const key of Object.keys(p) as DraftField[]) if (p[key] === undefined) delete p[key];
  return p;
}

const LABEL_NAMES: Partial<Record<DraftField, string>> = {
  roaster_name: 'roaster', coffee_name: 'coffee_name', region: 'region', producer: 'producer_or_farm',
  roast_class: 'roast_class_resolved', process: 'process_normalised', origin: 'origin_country', altitude_min: 'altitude_masl',
  species: 'species', decaf: 'decaf', tasting_notes: 'tasting_notes', variety: 'variety', agtron: 'agtron', intended_use: 'intended_use', roaster_recipe: 'roaster_recipe',
};

// What the form doesn't ask: editing a coffee must not lose it.
type NotOnForm = Pick<Bean, 'id' | 'created_at' | 'recipes' | 'recipe_in_use' | 'photo' | 'beans_photo' | 'buy_again'>;
export const notOnForm = ({ id, created_at, recipes, recipe_in_use, photo, beans_photo, buy_again }: Bean): NotOnForm => ({
  id, created_at, ...(recipes && { recipes }), ...(recipe_in_use && { recipe_in_use }), ...(photo && { photo }), ...(beans_photo && { beans_photo }), ...(buy_again !== undefined && { buy_again }),
});

// The coffee described by a checked draft. keep: what the form doesn't show.
export function draftToBean({ draft: d, fromLabel }: FormState, keep: NotOnForm & Pick<Bean, 'roaster_id'>): Bean {
  const evidence: Bean['from_label'] = {};
  for (const [field, name] of Object.entries(LABEL_NAMES) as [DraftField, string][]) {
    const found = fromLabel[field];
    if (found) evidence[name] = found;
  }
  const confidence = glossary.manual_entry.roast_confidence;
  return {
    ...keep,
    coffee_name: d.coffee_name.trim(),
    origin_country: d.origin || null,
    region: d.region.trim(),
    producer_or_farm: d.producer.trim(),
    variety: joinVarieties(d.variety, d.variety_other),
    species: d.species,
    process_normalised: d.process as Process,
    altitude_masl: { min: readNumber(d.altitude_min), max: readNumber(d.altitude_max), defaulted_from_origin: d.altitude_defaulted },
    roast_class_resolved: d.roast_class as RoastClass,
    roast_class_confidence: d.guessing ? confidence.guessing : confidence.printed,
    agtron: readNumber(d.agtron),
    intended_use: d.intended_use || null,
    tasting_notes: d.tasting_notes.trim(),
    decaf: d.decaf,
    roaster_recipe: d.roaster_recipe.trim(),
    notes: d.notes.trim(),
    from_label: evidence,
  };
}

export function newBag(id: string, beanId: string, d: Pick<BagDraft, 'roast_date' | 'weight_g' | 'best_before'>, now: Date): Bag {
  return {
    id, bean_id: beanId, created_at: now.toISOString(), status: 'active', roast_date: d.roast_date, open_date: localDate(now),
    finished_date: null, net_weight_g: readNumber(d.weight_g), best_before: d.best_before.trim(), freezer: [],
  };
}

// K picked the roast level by eye, as it isn't on the bag.
export const isGuess = (bean: Pick<Bean, 'roast_class_confidence'>): boolean => bean.roast_class_confidence === glossary.manual_entry.roast_confidence.guessing;

// The form for a saved bag. Every field counts as typed.
export function draftFrom(bean: Bean, bag: Bag, roaster: Roaster | undefined): FormState {
  const text = (n: number | null) => (n === null ? '' : String(n));
  const variety = splitVarieties(bean.variety);
  const draft: BagDraft = {
    roaster_name: roaster?.name ?? '', market: roaster?.market ?? 'SG', coffee_name: bean.coffee_name, origin: bean.origin_country ?? '',
    altitude_min: text(bean.altitude_masl.min), altitude_max: text(bean.altitude_masl.max), altitude_defaulted: bean.altitude_masl.defaulted_from_origin,
    roast_class: bean.roast_class_resolved, guessing: isGuess(bean),
    process: bean.process_normalised, roast_date: bag.roast_date, decaf: bean.decaf, species: bean.species, tasting_notes: bean.tasting_notes,
    weight_g: text(bag.net_weight_g), region: bean.region, producer: bean.producer_or_farm, variety: variety.known, variety_other: variety.other, agtron: text(bean.agtron),
    intended_use: bean.intended_use ?? '', roaster_recipe: bean.roaster_recipe, best_before: bag.best_before, notes: bean.notes,
  };
  const fromLabel: FormState['fromLabel'] = {};
  for (const [field, name] of Object.entries(LABEL_NAMES) as [DraftField, string][]) {
    if (bean.from_label[name]) fromLabel[field] = bean.from_label[name];
  }
  const typed = (Object.keys(draft) as DraftField[]).filter((f) => draft[f] !== '' && !fromLabel[f]);
  return { draft, typed, fromLabel };
}
