import { expect, it } from 'vitest';
import { moveBetween, takeBackTap, tapBack } from './move';

it('moves forward into a screen, and back out of it', () => {
  expect(moveBetween('/bags', '/bags/b1', false)).toBe('forward');
  expect(moveBetween('/bags/b1', '/bags/b1/edit', false)).toBe('forward');
  expect(moveBetween('/bags/b1', '/bags', false)).toBe('back');
  expect(moveBetween('/settings/basket', '/settings', false)).toBe('back');
});
it('follows the shot loop', () => {
  expect(moveBetween('/', '/timer', false)).toBe('up');
  expect(moveBetween('/timer', '/shots/new', false)).toBe('forward');
  expect(moveBetween('/shots/new', '/shots/s1', false)).toBe('forward');
  expect(moveBetween('/shots/s1', '/', false)).toBe('back');
});
it('follows the brew loop the same way', () => {
  expect(moveBetween('/', '/brew', false)).toBe('up');
  expect(moveBetween('/brew', '/brews/new', false)).toBe('forward');
  expect(moveBetween('/brews/new', '/brews/w1', false)).toBe('forward');
  expect(moveBetween('/brews/w1', '/', false)).toBe('back');
});
it('only swaps between tabs', () => expect(moveBetween('/', '/history', false)).toBe('swap'));
it('stays still when the app opens, and after a swipe', () => {
  expect(moveBetween(null, '/', false)).toBe('none');
  expect(moveBetween('/bags/b1', '/bags', true)).toBe('none');
});
it('remembers one tap on Back', () => {
  tapBack();
  expect([takeBackTap(), takeBackTap()]).toEqual([true, false]);
});
