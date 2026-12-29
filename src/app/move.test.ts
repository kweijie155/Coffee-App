import { expect, it } from 'vitest';
import { cameFrom, isBackTap, moveBetween, takeBackTap, tapBack } from './move';

it('moves forward into a screen, and back out of it', () => {
  expect(moveBetween('/bags', '/bags/b1', false)).toBe('forward');
  expect(moveBetween('/bags/b1', '/bags/b1/edit', false)).toBe('forward');
  expect(moveBetween('/bags/b1', '/bags', false)).toBe('back');
  expect(moveBetween('/settings/basket', '/settings', false)).toBe('back');
});
it('goes to the recipes of a coffee from its own page and from Dial in', () => {
  expect(moveBetween('/bags/b1', '/bags/b1/recipes', false)).toBe('forward');
  expect(moveBetween('/bags/b1/recipes', '/bags/b1', false)).toBe('back');
  expect(moveBetween('/', '/bags/b1/recipes', false)).toBe('forward');
  expect(moveBetween('/bags/b1/recipes', '/', false)).toBe('back');
});
it('follows the shot loop', () => {
  expect(moveBetween('/', '/timer', false)).toBe('up');
  expect(moveBetween('/shots/new', '/shots/s1', false)).toBe('forward');
  expect(moveBetween('/shots/s1', '/', false)).toBe('back');
});
it('follows the brew loop the same way', () => {
  expect(moveBetween('/', '/brew', false)).toBe('up');
  expect(moveBetween('/brews/new', '/brews/w1', false)).toBe('forward');
  expect(moveBetween('/brews/w1', '/', false)).toBe('back');
});
it('goes down again from a timer, into the form or back to Dial in', () => {
  expect(moveBetween('/timer', '/shots/new', false)).toBe('down');
  expect(moveBetween('/timer', '/', false)).toBe('down');
  expect(moveBetween('/brew', '/brews/new', false)).toBe('down');
});
it('moves to the side of the tab', () => {
  expect(moveBetween('/', '/history', false)).toBe('right');
  expect(moveBetween('/settings', '/bags', false)).toBe('left');
});
it('turns the page of a calendar from one month to another', () => {
  expect(moveBetween('/history/2026-12', '/history/2026-11', false)).toBe('earlier');
  expect(moveBetween('/history/2026-12', '/history/2027-01', false)).toBe('later');
  expect(moveBetween('/history', '/history/2026-12', false)).toBe('forward');
  expect(moveBetween('/history/2026-12', '/history', false, true)).toBe('back');
});

it('goes back when K taps Back, also between two screens that are as deep', () => {
  expect(moveBetween('/shots/s1', '/bags/b1', false)).toBe('forward');
  expect(moveBetween('/bags/b1', '/shots/s1', false, true)).toBe('back');
  expect(moveBetween('/timer', '/', false, true)).toBe('down');
});
it('stays still when the app opens, and after a swipe', () => {
  expect(moveBetween(null, '/', false)).toBe('none');
  expect(moveBetween('/bags/b1', '/bags', true)).toBe('none');
});
it('remembers one tap on Back', () => {
  tapBack();
  expect([takeBackTap(), takeBackTap()]).toEqual([true, false]);
});
it('tells the new screen about it, as often as it asks', () => {
  expect(isBackTap()).toBe(false);
  tapBack();
  expect([isBackTap(), isBackTap()]).toEqual([true, true]);
  takeBackTap();
  expect(isBackTap()).toBe(false);
});
it('finds the picture that flies to a new one: the same shot, or else the same bag', () => {
  expect(cameFrom('log:s2 bag:b1', ['log:s1', 'log:s2'])).toBe(1);
  expect(cameFrom('bag:b1', ['bag:b2', 'log:s9 bag:b1'])).toBe(1);
  expect(cameFrom('log:s2 bag:b1', ['bag:b1', 'log:s2'])).toBe(1);
  expect(cameFrom('bag:b1', ['bag:b12', 'log:s1'])).toBe(-1);
});
