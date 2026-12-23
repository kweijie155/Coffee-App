// Reproduces every case in docs/knowledge-bank/tests/golden_cases.json, which
// reference_engine.py generates. If this fails after a JSON change, regenerate
// with `npm run golden` and explain the change in the PR (CLAUDE.md).
import { describe, expect, it } from 'vitest';
import golden from '../../docs/knowledge-bank/tests/golden_cases.json';
import { prepareBean } from './bean';
import { espressoSource, onDial, withRecipes } from './convert';
import { espresso } from './espresso';
import { filterRecipe } from './filter';
import type { AnchorContext, BeanInput, FoundRecipe } from './types';

// Every field must match exactly. The golden file also lists small tolerances,
// but this test leaves them out on purpose: the engine copies the reference's
// rounding, so its numbers should be identical. A grind tolerance of 0.05 would
// hide a setting that is half a mark off on the dial, which is the smallest
// step the engine recommends.

const filterCases = {
  filter_v60_1cup: 'hoffmann_1cup_v60',
  iced_v60: 'iced_v60_app_default',
  filter_switch: 'hoffmann_switch',
} as const;
const testedOutputs = ['espresso', 'espresso_calibrated', 'espresso_fast_flow', ...Object.keys(filterCases)].sort();

// Fields the engine returns but the reference engine doesn't write.
const espressoExtras = ['flush_s', 'uncalibrated', 'anchor_setting'];
const filterExtras = ['uncalibrated', 'anchor_setting', 'rule_trace'];

// Checks the fields of both sides, so one that only the engine or only the
// golden file has also fails, unless it is a listed extra.
// Reading a failure: "expected <engine's value> to deeply equal <golden value>".
function expectExact(actual: object, expected: object | null, extras: string[]) {
  const got: Record<string, unknown> = { ...actual };
  const want: Record<string, unknown> = { ...expected };
  for (const key of new Set([...Object.keys(got), ...Object.keys(want)])) {
    if (extras.includes(key) && !(key in want)) continue;
    expect(got[key], key).toEqual(want[key]);
  }
}

describe('golden cases', () => {
  for (const c of golden.cases) {
    describe(c.id, () => {
      const bean = prepareBean(c.input as BeanInput);
      const a = c.assumptions;
      const espressoOptions = {
        anchor: a.espresso_anchor,
        anchorContext: a.anchor_context as AnchorContext,
        basketRatedG: a.basket_rated_g,
      };
      const outputs = c.expected as Record<string, object | null>;
      const goldenOutput = (name: string) => {
        expect(outputs[name], `${name} missing from golden_cases.json`).toBeDefined();
        return outputs[name];
      };

      it('has exactly the outputs this file tests', () => {
        expect(Object.keys(outputs).sort()).toEqual(testedOutputs);
      });

      it('espresso (classic)', () => {
        const want = goldenOutput('espresso');
        expectExact(espresso(bean, espressoOptions), want, espressoExtras);
      });

      it('espresso (calibrated on another bag)', () => {
        const { anchor, anchor_context, basket_rated_g, chirp_point } = a.calibrated;
        const got = espresso(bean, { anchor, anchorContext: anchor_context as AnchorContext, basketRatedG: basket_rated_g, chirpPoint: chirp_point });
        expectExact(got, goldenOutput('espresso_calibrated'), espressoExtras);
        expect(got.uncalibrated).toBe(false);
      });

      it('espresso (fast flow)', () => {
        const want = goldenOutput('espresso_fast_flow');
        const run = () => espresso(bean, { ...espressoOptions, mode: 'fast_flow' });
        // null means fast flow doesn't suit this roast, so the engine must refuse.
        if (want === null) expect(run).toThrow(/Fast-flow/);
        else expectExact(run(), want, espressoExtras);
      });

      for (const [name, recipeId] of Object.entries(filterCases)) {
        it(name, () => {
          const want = goldenOutput(name);
          expectExact(filterRecipe(bean, { recipeId, anchor: a.filter_anchor }), want, filterExtras);
        });
      }
    });
  }
});

// The same made-up recipes from elsewhere, carried over by both programs.
describe('golden conversions', () => {
  const { grind, espresso: shots, filter: brews } = golden.conversions;
  const beanOf = (id: string) => prepareBean(golden.cases.find((c) => c.id === id)!.input as BeanInput);
  const found = (recipe: unknown) => recipe as FoundRecipe; // JSON has no pairs, only lists

  it.each(grind)('$grinder at $grind', ({ grinder, grind: text, theirs, setting }) => {
    expect(onDial(grinder === 'microns' ? '' : grinder, text)).toMatchObject({ grinder, theirs, setting });
  });
  it.each(shots)('an espresso of $recipe.dose_g g to $recipe.out_g g for $bean', ({ bean, recipe, source, expected }) => {
    expect(espressoSource(found(recipe))).toEqual(source);
    expectExact(espresso(beanOf(bean), { basketRatedG: 18, source: espressoSource(found(recipe)) }), expected, espressoExtras);
  });
  it.each(brews)('a V60 recipe for $bean', ({ bean, anchor, recipe, expected }) => {
    const rules = withRecipes([found(recipe)]);
    expectExact(filterRecipe(beanOf(bean), { recipeId: 'golden', anchor }, rules), expected, filterExtras);
  });
});
