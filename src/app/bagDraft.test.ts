import { describe, expect, it } from 'vitest';
import { espressoFound, v60Found } from '../engine/testRecipes';
import { parseLabel } from '../parser/label';
import { bag, bean, roaster } from '../storage/testData';
import { applyLabel, checkDraft, draftFrom, draftToBean, emptyForm, guessFromBeans, knownRoaster, newBag, notOnForm, stillNeeded, toCheck, typedOnly, typeField } from './bagDraft';
import { readNumber } from './numbers';

const today = '2026-12-22';
const paste = (text: string, state = emptyForm) => applyLabel(state, parseLabel(text, { today }));
const keep = { id: 'b1', created_at: '2026-12-22T00:00:00Z', roaster_id: null };

describe('origin and altitude', () => {
  it('fills the typical altitude and marks it', () => {
    const s = typeField(emptyForm, 'origin', 'Ethiopia');
    expect(s.draft).toMatchObject({ altitude_min: '1800', altitude_max: '2200', altitude_defaulted: true });
    expect(draftToBean(s, keep).altitude_masl).toEqual({ min: 1800, max: 2200, defaulted_from_origin: true });
  });
  it('drops the mark once K edits it, and then leaves it alone', () => {
    let s = typeField(typeField(emptyForm, 'origin', 'Ethiopia'), 'altitude_min', '1950');
    expect(s.draft.altitude_defaulted).toBe(false);
    s = typeField(s, 'origin', 'Brazil');
    expect(s.draft).toMatchObject({ altitude_min: '1950', altitude_max: '2200' });
  });
  it('leaves altitude empty for a blend', () => {
    const s = typeField(typeField(emptyForm, 'origin', 'Ethiopia'), 'origin', 'Blend / several origins');
    expect(draftToBean(s, keep).altitude_masl).toEqual({ min: null, max: null, defaulted_from_origin: false });
  });
  it('ticks robusta for Vietnam (robusta), and unticks it again', () => {
    const s = typeField(emptyForm, 'origin', 'Vietnam (robusta)');
    expect(s.draft.species).toEqual(['robusta']);
    expect(typeField(s, 'origin', 'Kenya').draft.species).toEqual(['arabica']);
    const own = typeField(typeField(emptyForm, 'species', ['liberica']), 'origin', 'Vietnam (robusta)');
    expect(own.draft.species).toEqual(['liberica']);
  });
});

describe('pasting a label', () => {
  const label = 'Ethiopia\nProcess: Natural\nLight roast\nRoasted on 9 Dec 2026\n1,950-2,200 masl\n250 g';
  it('fills empty fields and remembers the words it used', () => {
    const s = paste(label);
    expect(s.draft).toMatchObject({ origin: 'Ethiopia', process: 'natural', roast_class: 'light', guessing: false, roast_date: '2026-12-09', altitude_min: '1950', altitude_defaulted: false, weight_g: '250' });
    expect(s.fromLabel.process).toEqual({ confidence: 0.9, evidence: 'Natural' });
  });
  it('never changes what K typed', () => {
    const s = paste(label, typeField(typeField(emptyForm, 'process', 'washed'), 'origin', 'Kenya'));
    expect(s.draft).toMatchObject({ process: 'washed', origin: 'Kenya', roast_class: 'light', altitude_min: '1950' });
    expect(s.fromLabel.process).toBeUndefined();
  });
  it('takes the "from label" mark away once K edits the field', () => {
    expect(typeField(paste(label), 'process', 'honey').fromLabel.process).toBeUndefined();
  });
  it('fills a field again after K empties it', () => {
    expect(paste(label, typeField(typeField(emptyForm, 'process', 'washed'), 'process', '')).draft.process).toBe('natural');
  });
  it('ticks "I\'m guessing" for katakana roast names', () => {
    expect(paste('シティロースト').draft).toMatchObject({ roast_class: 'medium', guessing: true });
  });
});

describe('reading again', () => {
  it('leaves nothing of the first reading behind, and everything K typed', () => {
    const typed = typeField(typeField(emptyForm, 'roaster_name', 'Low Tide'), 'altitude_min', '1700');
    const first = paste('Ethiopia\nRegion: Kochere\nシティロースト\nVariety: Geisha, Mystery 5\n250 g', typed);
    expect(first.draft).toMatchObject({ origin: 'Ethiopia', guessing: true, variety_other: 'Mystery 5', altitude_min: '1700' });
    expect(typedOnly(first)).toEqual(typed);
    expect(paste('Kenya', typedOnly(first)).draft).toMatchObject({ roaster_name: 'Low Tide', origin: 'Kenya', region: '', roast_class: '', guessing: false, weight_g: '' });
  });
  it('takes back a typical altitude that came with an origin from the label', () => {
    expect(typedOnly(paste('Ethiopia')).draft).toEqual(emptyForm.draft);
  });
});

describe('names and places from a label', () => {
  const label = 'PAPER BOAT ROASTERS\nCoffee: Kochere\nRegion: Yirgacheffe\nProducer: Halo Beriti\nEthiopia';
  it('fills them in', () => {
    expect(paste(label).draft).toMatchObject({ roaster_name: 'Paper Boat Roasters', coffee_name: 'Kochere', region: 'Yirgacheffe', producer: 'Halo Beriti' });
  });
  it('never over what K typed', () => {
    const s = paste(label, typeField(typeField(emptyForm, 'roaster_name', 'Paper Boat'), 'region', 'Kochere'));
    expect(s.draft).toMatchObject({ roaster_name: 'Paper Boat', region: 'Kochere', coffee_name: 'Kochere' });
    expect(s.fromLabel.roaster_name).toBeUndefined();
  });
  it('remembers the words, also after saving', () => {
    const s = paste(label);
    const saved = draftToBean(s, keep);
    expect(saved).toMatchObject({ coffee_name: 'Kochere', region: 'Yirgacheffe', producer_or_farm: 'Halo Beriti' });
    expect(draftFrom(saved, bag(), roaster).fromLabel).toMatchObject({ coffee_name: { evidence: 'Kochere' }, region: { evidence: 'Yirgacheffe' }, producer: { evidence: 'Halo Beriti' } });
  });
});

describe('a roaster K already has', () => {
  const mine = [{ id: 'r1', name: 'Paper Boat', market: 'SG' as const }, { id: 'r2', name: 'Low Tide Coffee', market: 'US' as const }];
  it('is found under another spelling', () => {
    expect(knownRoaster('PAPER BOAT ROASTERS', mine)?.id).toBe('r1');
    expect(knownRoaster('Low Tide Coffee Roasters', mine)?.id).toBe('r2');
    expect(knownRoaster('low tide', mine)?.id).toBe('r2');
  });
  it('is not mixed up with another one', () => {
    expect(knownRoaster('Paper Moon Roasters', mine)).toBeUndefined();
    expect(knownRoaster('Coffee Roasters', mine)).toBeUndefined();
    expect(knownRoaster('', [{ id: 'r3', name: 'Coffee', market: 'SG' }])).toBeUndefined();
  });
  it('keeps its name when a label spells it differently', () => {
    expect(applyLabel(emptyForm, parseLabel('PAPER BOAT ROASTERS\nEthiopia', { today }), mine).draft.roaster_name).toBe('Paper Boat');
  });
  it('needs no check, and neither does a coffee bought from them before', () => {
    const label = parseLabel('Roaster: Paper Boat (?)\nCoffee: Kochere (?)\nEthiopia', { today });
    const before = [{ coffee_name: 'Kochere', roaster_id: 'r1' }];
    const asked = (...known: Parameters<typeof applyLabel> extends [unknown, unknown, ...infer K] ? K : never) => {
      const s = applyLabel(emptyForm, label, ...known);
      return [toCheck(s, 'roaster_name'), toCheck(s, 'coffee_name')];
    };
    expect(asked()).toEqual([true, true]);
    expect(asked(mine)).toEqual([false, true]);
    expect(asked(mine, before)).toEqual([false, false]);
    expect(asked(mine, [{ coffee_name: 'Kochere', roaster_id: 'r2' }])).toEqual([false, true]); // another roaster's
  });
});

describe('a recipe on the bag', () => {
  it('fills in the roaster\'s recipe, unless K typed one', () => {
    const text = 'Kochere\nFilter: 15 g, 250 g, 94 °C';
    expect(paste(text).draft.roaster_recipe).toBe('Recipe: Filter\nCoffee: 15 g\nWater: 250 g\nTemperature: 94 C');
    expect(paste(text, typeField(emptyForm, 'roaster_recipe', 'mine')).draft.roaster_recipe).toBe('mine');
  });
});

describe('what K should look at after reading', () => {
  it('asks to check only what the app is not sure of', () => {
    const s = paste('Coffee: Kochere (?)\nProcess: Washed\nLIGHT\nEthiopia');
    expect([toCheck(s, 'coffee_name'), toCheck(s, 'roast_class'), toCheck(s, 'process'), toCheck(s, 'origin'), toCheck(s, 'weight_g')]).toEqual([true, true, false, false, false]);
  });
  it('says what a recipe still needs', () => {
    expect(stillNeeded(emptyForm.draft)).toEqual(['roast level', 'process', 'roast date']);
    expect(stillNeeded(paste('Process: Washed\nRoast: light\nRoasted on 9 Dec 2026').draft)).toEqual([]);
  });
});

describe('checks', () => {
  const good = { ...emptyForm.draft, roast_class: 'light' as const, process: 'washed' as const, roast_date: '2026-12-09' };
  it('needs roast level, process and roast date', () => {
    expect(Object.keys(checkDraft(emptyForm.draft, today)).sort()).toEqual(['process', 'roast_class', 'roast_date']);
    expect(checkDraft(good, today)).toEqual({});
  });
  it('rejects a roast date in the future or over a year old, and says why', () => {
    expect(checkDraft({ ...good, roast_date: '2026-12-23' }, today).roast_date).toBe('23 December 2026 is in the future.');
    expect(checkDraft({ ...good, roast_date: '2025-12-01' }, today).roast_date).toMatch(/more than 365 days/);
    expect(checkDraft({ ...good, roast_date: '2025-12-01' }, today, { ...good, roast_date: '2025-12-01' })).toEqual({}); // editing an old bag
  });
  it('checks the optional numbers', () => {
    expect(Object.keys(checkDraft({ ...good, weight_g: '0', agtron: 'abc', altitude_min: '2000', altitude_max: '1500' }, today)).sort()).toEqual(['agtron', 'altitude_max', 'weight_g']);
  });
});

describe('saving', () => {
  it('stores 0.9 for a printed roast level and 0.5 for a guess', () => {
    expect(draftToBean(emptyForm, keep).roast_class_confidence).toBe(0.9);
    expect(draftToBean(typeField(emptyForm, 'guessing', true), keep).roast_class_confidence).toBe(0.5);
  });
  it('gives the same coffee back when a saved bag is opened and saved again', () => {
    const saved = bean({ agtron: 65, roast_class_confidence: 0.5, origin_country: null });
    expect(draftToBean(draftFrom(saved, bag(), roaster), { id: saved.id, created_at: saved.created_at, roaster_id: 'r1' })).toEqual(saved);
  });
  it('keeps what the form doesn\'t show, such as the recipes K added', () => {
    const saved = bean({ recipes: [espressoFound, v60Found], recipe_in_use: { filter: 'f1' }, roast_class_printed: 'medium' });
    expect(draftToBean(typeField(draftFrom(saved, bag(), roaster), 'notes', 'nice'), saved)).toEqual({ ...saved, notes: 'nice' });
  });
  it('opens a new bag today, with an empty weight as null', () => {
    expect(newBag('g1', 'b1', { roast_date: '2026-12-09', weight_g: '', best_before: '' }, new Date('2026-12-22T09:00:00'))).toMatchObject({ net_weight_g: null, open_date: today, status: 'active' });
  });
});

describe('readNumber', () => {
  it('reads commas, and tells empty from wrong', () => {
    expect([readNumber('18,5'), readNumber(' 36 '), readNumber('.5')]).toEqual([18.5, 36, 0.5]);
    expect(readNumber(' ')).toBeNull();
    expect([readNumber('abc'), readNumber('-3'), readNumber('1.2.3')]).toEqual([NaN, NaN, NaN]);
  });
});

describe('varieties', () => {
  it('takes them from the label, known ones as picks and the rest as text', () => {
    const s = paste('Ethiopia\nVariety: Geisha, Mystery 5');
    expect(s.draft).toMatchObject({ variety: ['Gesha'], variety_other: 'Mystery 5' });
    expect(draftToBean(s, keep)).toMatchObject({ variety: 'Gesha, Mystery 5', from_label: { variety: { evidence: 'Geisha, Mystery 5' } } });
  });
  it('leaves what K picked or typed alone, but fills in after a pick is undone', () => {
    const label = 'Variety: Heirloom';
    expect(paste(label, typeField(emptyForm, 'variety', ['SL28'])).draft.variety).toEqual(['SL28']);
    expect(paste(label, typeField(emptyForm, 'variety_other', 'mine')).draft).toMatchObject({ variety: [], variety_other: 'mine' });
    expect(paste(label, typeField(typeField(emptyForm, 'variety', ['SL28']), 'variety', [])).draft.variety).toEqual(['Heirloom']);
  });
});

describe('a guess from the photo of the beans', () => {
  const guessed = guessFromBeans(emptyForm, 'medium_dark');
  it('fills in the level as a guess', () => {
    expect(guessed.draft).toMatchObject({ roast_class: 'medium_dark', guessing: true });
    expect(guessed.fromLabel.roast_class).toBeUndefined();
  });
  it('gives way to what the bag says, read later', () => {
    expect(paste('Roast level: Light', guessed).draft).toMatchObject({ roast_class: 'light', guessing: false });
    expect(paste('Origin: Kenya', guessed).draft).toMatchObject({ roast_class: 'medium_dark', guessing: true });
  });
  it('replaces an earlier guess of K, and leaves the level on the bag alone', () => {
    const mine = typeField(typeField(emptyForm, 'roast_class', 'light'), 'guessing', true);
    expect(guessFromBeans(mine, 'dark').draft).toMatchObject({ roast_class: 'dark', guessing: true });
    const printed = paste('Roast level: Light');
    expect(guessFromBeans(printed, 'dark')).toBe(printed);
    const known = typeField(emptyForm, 'roast_class', 'light');
    expect(guessFromBeans(known, 'dark')).toBe(known);
  });
});

describe('what the form does not ask', () => {
  const photo = { at: '2026-12-20T00:00:00.000Z', colour: { hue: 33, chroma: 0.18, light: 0.63 } };
  const beans_photo = { at: '2026-12-20T00:00:00.000Z', light: 31.5, part: null };
  it('stays with the coffee when K edits it', () => {
    const before = bean({ id: 'bean-1', roaster_id: 'r-1', photo, beans_photo, buy_again: false, recipes: [], recipe_in_use: { espresso: 'r9' } });
    expect(notOnForm(before)).toEqual({ id: 'bean-1', created_at: before.created_at, photo, beans_photo, buy_again: false, recipes: [], recipe_in_use: { espresso: 'r9' } });
  });
  it('is not there when it never was, so the backup stays valid', () => {
    expect(Object.keys(notOnForm(bean({ id: 'bean-1' }))).sort()).toEqual(['created_at', 'id']);
  });
});
