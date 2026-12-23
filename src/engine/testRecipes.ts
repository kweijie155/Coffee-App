// Made-up recipes for the tests, as K might find them.
import type { FoundRecipe, FoundStep } from './types';

export const espressoFound: FoundRecipe = {
  id: 'r1', kind: 'espresso', added_at: '2026-12-23T00:00:00.000Z', by: 'Paper Boat Roasters', url: null, fit: 'this_coffee', why: '',
  dose_g: 18, out_g: 42, ratio: null, temp_c: 93, time_s: null, from_first_drip: false, gear: '', grinder: '', grind: '', steps: [], notes: '',
};

export const pour = (at_s: number, to_g: number | null, say: string, valve: FoundStep['valve'] = null): FoundStep => ({ at_s, to_g, say, valve });

export const v60Found: FoundRecipe = {
  ...espressoFound, id: 'f1', kind: 'filter', gear: 'Hario V60 02', dose_g: 15, out_g: 250, temp_c: 94, time_s: [165, 195], grinder: 'Comandante C40', grind: '24 clicks',
  steps: [pour(0, 45, 'Pour to {g} and swirl'), pour(45, 150, 'Pour to {g}'), pour(80, 250, 'Pour to {g}'), pour(110, null, 'Swirl gently')],
};

export const switchFound: FoundRecipe = {
  ...espressoFound, id: 's1', kind: 'filter', gear: 'Hario Switch', dose_g: 15, out_g: 250, temp_c: 92, time_s: [210, 210],
  steps: [pour(0, 50, 'Close the valve and pour to {g}', 'closed'), pour(30, 250, 'Pour to {g}'), pour(150, null, 'Open the valve', 'open')],
};

// The first half runs through before the valve closes.
export const hybridFound: FoundRecipe = {
  ...switchFound, id: 'h1', dose_g: 20, out_g: 280,
  steps: [pour(0, 60, 'Pour to {g}', 'open'), pour(30, 120, 'Pour to {g}'), pour(75, 280, 'Close the valve and pour to {g}', 'closed'), pour(105, null, 'Open the valve', 'open')],
};
