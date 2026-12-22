import { describe, expect, it } from 'vitest';
import { glossary, originAltitudes } from './glossary';
import { parseLabel } from './label';
import { joinVarieties, splitVarieties, varietiesFor, varietyGroups } from './variety';

const all = varietyGroups().flatMap((g) => g.names);
const parse = (text: string) => parseLabel(text, { today: '2026-12-22' }).fields.variety?.value;

describe('the variety list', () => {
  it('names each variety once', () => {
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(['Heirloom', 'Gesha', 'SL28', 'Pacamara', 'Sigararutang']));
  });
  it('only suggests, renames or explains varieties it lists', () => {
    const v = glossary.varieties;
    const used = [...Object.values(v.common_by_origin).flat(), ...v.common, ...Object.keys(v.also_written), ...Object.keys(v.other_name)];
    expect(used.filter((name) => !all.includes(name))).toEqual([]);
  });
  it('knows every origin the form offers', () => {
    expect(Object.keys(originAltitudes()).filter((o) => !(o in glossary.varieties.common_by_origin))).toEqual([]);
  });
  it('does not write one name two ways', () => {
    const words = Object.values(glossary.varieties.also_written).flat();
    expect(new Set(words).size).toBe(words.length);
    for (const w of words) expect(splitVarieties(w).known).toHaveLength(1);
  });
});

describe('suggestions for an origin', () => {
  it('starts with heirloom for Ethiopia', () => expect(varietiesFor('Ethiopia')[0]).toBe('Heirloom'));
  it('falls back to the common ones', () => expect(varietiesFor('')).toEqual(glossary.varieties.common));
  it('suggests no arabica types for robusta', () => expect(varietiesFor('Vietnam (robusta)')).toEqual([]));
});

describe('reading and writing the variety text', () => {
  it('splits a printed list, and keeps what it does not know', () => {
    expect(splitVarieties('Heirloom, 74110')).toEqual({ known: ['Heirloom', '74110'], other: '' });
    expect(splitVarieties('Caturra & Castillo / Tabi')).toEqual({ known: ['Caturra', 'Castillo', 'Tabi'], other: '' });
    expect(splitVarieties('Red Bourbon and Mystery 5')).toEqual({ known: ['Red Bourbon'], other: 'Mystery 5' });
    expect(splitVarieties('')).toEqual({ known: [], other: '' });
  });
  it('knows other spellings', () => {
    expect(splitVarieties('Ethiopian landraces, Geisha, SL-28, Catuaí').known).toEqual(['Heirloom', 'Gesha', 'SL28', 'Catuai']);
  });
  it('joins them back without repeats', () => {
    expect(joinVarieties(['Heirloom'], ' my own,, geisha , heirloom')).toBe('Heirloom, my own, Gesha');
    expect(joinVarieties([], '')).toBe('');
  });
});

describe('varieties on a pasted label', () => {
  it('finds them without a "Variety" label', () => {
    expect(parse('Ethiopia Kochere Heirloom\nWashed process')).toBe('Heirloom');
    expect(parse('Kenya AA\nSL28, SL-34 & Ruiru 11')).toBe('SL28, SL34, Ruiru 11');
    expect(parse('Panama Geisha')).toBe('Gesha');
    expect(parse('Colombia Pink Bourbon')).toBe('Pink Bourbon');
  });
  it('wants the label for words that also mean something else', () => {
    expect(parse('Aged in bourbon barrels')).toBeUndefined();
    expect(parse('Java Estate')).toBeUndefined();
    expect(parse('Colombia Huila')).toBeUndefined();
    expect(parse('Variety: Bourbon')).toBe('Bourbon');
  });
  it('trusts the "Variety" line over the rest', () => {
    expect(parse('Gesha Village Estate\nVariety: Heirloom')).toBe('Heirloom');
  });
  it('leaves the tasting notes alone', () => {
    expect(parse('Tasting notes: heirloom tomato, plum')).toBeUndefined();
  });
});
