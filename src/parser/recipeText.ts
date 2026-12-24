// A recipe written out: in one line to look at, or in the app's own form, which
// parseRecipes reads back.
import { mmss, type FoundRecipe } from '../engine';
import type { ReadRecipe } from './recipe';

const span = (values: number[], show: (n: number) => string) => [...new Set(values)].map(show).join('-');
export const ratioText = ({ ratio }: Pick<ReadRecipe, 'ratio'>): string | null => (ratio ? `1:${ratio}` : null);
export const timeText = ({ kind, time_s, from_first_drip: drip }: Pick<ReadRecipe, 'kind' | 'time_s' | 'from_first_drip'>): string | null =>
  time_s && (kind === 'espresso' ? `${span(time_s, String)} s` : span(time_s, mmss)) + (drip ? ' from the first drip' : '');

// What they say, in their numbers: "18 g to 42 g, 28-32 s, 93 °C".
export function recipeLine(recipe: ReadRecipe | FoundRecipe): string {
  const { kind, dose_g: dose, out_g: out, temp_c: temp } = recipe;
  const amounts = dose && out ? [`${dose} g to ${out} g`] : [dose && `${dose} g`, out && `${out} g ${kind === 'filter' ? 'of water' : 'out'}`, ratioText(recipe)];
  return [...amounts, timeText(recipe), temp && `${temp} °C`].filter(Boolean).join(', ');
}

const FIT: Record<NonNullable<FoundRecipe['fit']>, string> = { this_coffee: 'this coffee', this_roaster: 'this roaster', similar_coffee: 'similar coffee', method: 'any coffee' };

export function recipeText(r: ReadRecipe | FoundRecipe): string {
  const espresso = r.kind === 'espresso';
  const line = (name: string, value: string | number | null, unit = '') => (value === null || value === '' ? [] : [`${name}: ${value}${unit}`]);
  return [
    `Recipe: ${espresso ? 'Espresso' : 'Filter'}`,
    ...line('By', r.by),
    ...line('Link', r.url),
    ...line('For', r.fit && FIT[r.fit]),
    ...line('Why', r.why),
    ...line(espresso ? 'Machine' : 'Brewer', r.gear),
    ...line('Coffee', r.dose_g, ' g'),
    ...line(espresso ? 'Out' : 'Water', r.out_g, ' g'),
    ...line('Ratio', ratioText(r)),
    ...line('Temperature', r.temp_c, ' C'),
    ...line('Grinder', r.grinder),
    ...line('Grind', r.grind),
    ...line('Time', timeText(r)),
    ...r.steps.map((s) => {
      const said = /\b(?:open|clos)/i.test(s.say);
      return `${mmss(s.at_s)} ${s.say.replace('{g}', `${s.to_g} g`)}${s.valve && !said ? ` (valve ${s.valve})` : ''}`;
    }),
    ...line('Notes', r.notes),
  ].join('\n');
}
