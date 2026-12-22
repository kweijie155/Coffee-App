import { describe, expect, it } from 'vitest';
import { parseLabel } from '../parser/label';
import { bag, bean, roaster } from '../storage/testData';
import { applyLabel, checkDraft, draftFrom, draftToBean, emptyForm, newBag, typeField } from './bagDraft';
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
