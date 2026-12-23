import { expect, it } from 'vitest';
import { glossary } from '../parser/glossary';
import { flavours } from './flavours';

const names = (notes: string) => flavours(notes).map((f) => [f.word, f.picture]);

it('splits notes the way bags print them', () => {
  expect(names('Jasmine, peach; black tea')).toEqual([['Jasmine', 'flower'], ['Peach', 'peach'], ['Black tea', 'tea']]);
  expect(names('milk chocolate / hazelnut\ncaramel & orange')).toEqual([['Milk chocolate', 'chocolate'], ['Hazelnut', 'nut'], ['Caramel', 'caramel'], ['Orange', 'citrus']]);
  expect(names('Plum and cocoa.')).toEqual([['Plum', 'peach'], ['Cocoa', 'chocolate']]);
});
it('takes the longest word that fits', () => {
  expect(names('grapefruit, white grape, pineapple, green apple')).toEqual([['Grapefruit', 'citrus'], ['White grape', 'grape'], ['Pineapple', 'tropical'], ['Green apple', 'apple']]);
});
it('keeps a note it does not know, without a picture', () => expect(names('umami')).toEqual([['Umami', null]]));
it('knows more than one of a fruit', () => {
  expect(names('strawberries, peaches, plums, cherries')).toEqual([['Strawberries', 'berry'], ['Peaches', 'peach'], ['Plums', 'peach'], ['Cherries', 'berry']]);
});
it('does not find a flavour inside another word', () => expect(names('steamy')).toEqual([['Steamy', null]]));
it('shows each note once', () => expect(names('Peach, peach')).toHaveLength(1));
it('leaves a whole sentence alone', () => expect(flavours('A coffee that reminds me of a long summer evening by the sea')).toEqual([]));
it('has nothing to show for no notes', () => expect(flavours('  ')).toEqual([]));
it('knows every flavour the label rules know', () => {
  const known = Object.values(glossary.tasting_note_priors).filter(Array.isArray).flat() as string[];
  expect(known.length).toBeGreaterThan(40);
  expect(known.filter((word) => flavours(word)[0]?.picture == null)).toEqual([]);
});
