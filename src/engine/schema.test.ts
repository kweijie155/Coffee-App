// Every recommendation must validate against Recommendation in
// docs/knowledge-bank/data/schemas.json, and every published recipe against LibraryRecipe.
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import schemas from '../../docs/knowledge-bank/data/schemas.json';
import golden from '../../docs/knowledge-bank/tests/golden_cases.json';
import { recommend } from './recommend';
import { defaultRules } from './rules';
import type { BeanInput } from './types';

// strict: false because schemas.json keeps several schemas side by side at its
// top level. validateFormats: false skips "date-time" checks, which need an
// extra package and add nothing here.
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema(schemas, 'schemas.json');
const validate = ajv.getSchema('schemas.json#/Recommendation');

describe('Recommendation schema', () => {
  it('compiles', () => {
    expect(validate).toBeDefined();
  });

  for (const c of golden.cases) {
    for (const calibrated of [false, true]) {
      it(`${c.id} (${calibrated ? 'calibrated' : 'uncalibrated'}) validates`, () => {
        const rec = recommend(
          c.input as BeanInput,
          {
            filter_recipe_id: 'hoffmann_switch',
            basket_rated_g: calibrated ? 18 : null,
            espresso_anchor: calibrated ? 1.7 : null,
            filter_anchor: calibrated ? 9.2 : null,
          },
          new Date('2026-12-21T08:00:00Z'),
        );
        const ok = validate!(rec);
        expect(validate!.errors ?? [], JSON.stringify(validate!.errors)).toEqual([]);
        expect(ok).toBe(true);
      });
    }
  }
});

describe('LibraryRecipe schema', () => {
  const recipe = ajv.getSchema('schemas.json#/LibraryRecipe')!;

  it.each(defaultRules.lib.recipes)('$id validates', (r) => {
    recipe(r);
    expect(recipe.errors ?? []).toEqual([]);
  });

  it('refuses a misspelled field, a missing source and a filter recipe without its pours', () => {
    const [filter] = defaultRules.lib.recipes.filter((r) => r.kind === 'filter');
    expect(recipe({ ...filter, grinderr: 'C40' })).toBe(false);
    expect(recipe({ ...filter, tag: 'heuristic' })).toBe(false);
    expect(recipe({ ...filter, steps: undefined })).toBe(false);
  });
});
