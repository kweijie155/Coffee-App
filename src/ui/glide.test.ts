import { expect, it } from 'vitest';
import { wayOf } from './glide';

const at = (top: number) => ({ top, bottom: top + 200 });

it('glides what K sees before or after a change', () => {
  expect(wayOf(at(100), at(390), 800)).toBe(-290); // makes room
  expect(wayOf(at(700), at(990), 800)).toBe(-290); // off the screen
  expect(wayOf(at(900), at(610), 800)).toBe(290); // onto it
  expect(wayOf(at(100), at(100), 800)).toBe(0);
});
it('lets what K sees neither before nor after be', () => {
  expect(wayOf(at(900), at(1190), 800)).toBe(0);
  expect(wayOf(undefined, at(900), 800)).toBe(0);
});
it('lets come in what is new, and what was further away than a screen', () => {
  expect(wayOf(undefined, at(100), 800)).toBe('new');
  expect(wayOf(at(3000), at(100), 800)).toBe('new');
  expect(wayOf(at(100), at(3000), 800)).toBe(0); // no card races through the others
});
