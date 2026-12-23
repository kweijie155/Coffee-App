import { expect, it } from 'vitest';
import { brew, shot } from '../storage/testData';
import { newestFirst } from './log';

it('puts shots and brews in one list, newest first', () => {
  const shots = [shot({ id: 's1', timestamp: '2026-12-20T01:00:00Z' }), shot({ id: 's2', timestamp: '2026-12-22T01:00:00Z' })];
  const brews = [brew({ id: 'b1', timestamp: '2026-12-21T01:00:00Z' })];
  expect(newestFirst(shots, brews).map((e) => e.id)).toEqual(['s2', 'b1', 's1']);
});
