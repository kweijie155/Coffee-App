// Reproduces every case in docs/knowledge-bank/tests/golden_cases.json, which
// reference_engine.py generates. If this fails after a JSON change, regenerate
// with `npm run golden` and explain the change in the PR (CLAUDE.md).
import { describe, expect, it } from 'vitest';
import golden from '../../docs/knowledge-bank/tests/golden_cases.json';
import { prepareBean } from './bean';
import { espresso } from './espresso';
import { filterRecipe } from './filter';
import type { AnchorContext, BeanInput } from './types';

type Tolerances = Record<string, number>;
const tolerances: Tolerances = golden.tolerance;

// Compare only the keys the golden file lists; the engine may return more.
function expectMatches(actual: object, expected: object) {
  const got = actual as Record<string, unknown>;
  for (const [key, want] of Object.entries(expected)) {
    const tol = tolerances[key];
    if (tol === undefined) {
      expect(got[key], key).toEqual(want);
    } else if (Array.isArray(want)) {
      const arr = got[key] as number[];
      expect(arr, key).toHaveLength(want.length);
      want.forEach((w, i) => expect(Math.abs(arr[i] - (w as number)), `${key}[${i}]`).toBeLessThanOrEqual(tol + 1e-9));
    } else {
      expect(Math.abs((got[key] as number) - (want as number)), key).toBeLessThanOrEqual(tol + 1e-9);
    }
  }
}

const filterCases = {
  filter_v60_1cup: 'hoffmann_1cup_v60',
  iced_v60: 'iced_v60_app_default',
  filter_switch: 'hoffmann_switch',
} as const;

describe('golden cases', () => {
  for (const c of golden.cases) {
    describe(c.id, () => {
      const bean = prepareBean(c.input as BeanInput);
      const a = c.assumptions;
      const expected = c.expected as Record<string, object | null>;

      it('espresso (classic)', () => {
        const got = espresso(bean, {
          anchor: a.espresso_anchor,
          anchorContext: a.anchor_context as AnchorContext,
          basketRatedG: a.basket_rated_g,
        });
        expectMatches(got, expected.espresso!);
      });

      it('espresso (fast flow)', () => {
        if (expected.espresso_fast_flow === null) {
          expect(() => espresso(bean, { mode: 'fast_flow', basketRatedG: a.basket_rated_g })).toThrow();
          return;
        }
        const got = espresso(bean, {
          anchor: a.espresso_anchor,
          anchorContext: a.anchor_context as AnchorContext,
          basketRatedG: a.basket_rated_g,
          mode: 'fast_flow',
        });
        expectMatches(got, expected.espresso_fast_flow);
      });

      for (const [key, recipeId] of Object.entries(filterCases)) {
        it(key, () => {
          expect(expected[key], `${key} missing from golden_cases.json`).toBeTruthy();
          const got = filterRecipe(bean, { recipeId, anchor: a.filter_anchor });
          expectMatches(got, expected[key]!);
        });
      }
    });
  }
});
