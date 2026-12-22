import { describe, expect, it } from 'vitest';
import { features, modifierApplies } from './features';
import { defaultRules, type ModifierWhen, type Rules } from './rules';
import type { FeatureBean } from './types';

// A bean that triggers the given condition. Confidence 0.5 keeps overlap
// damping off, so each modifier applies at full strength.
function beanFor(when: ModifierWhen): FeatureBean {
  const bean: FeatureBean = { roast_class: 'medium', roast_confidence: 0.5, effective_age_days: 10, species: ['arabica'] };
  if (when.process !== undefined) bean.process = when.process;
  if (when.altitude_band !== undefined) bean.altitude_band = when.altitude_band;
  if (when.decaf !== undefined) bean.decaf = when.decaf;
  if (when.frozen !== undefined) bean.frozen = when.frozen;
  if (when.species_includes !== undefined) bean.species = ['arabica', when.species_includes[0]];
  return bean;
}

function withoutModifier(id: string): Rules {
  return { ...defaultRules, esp: { ...defaultRules.esp, modifiers: defaultRules.esp.modifiers.filter((m) => m.id !== id) } };
}

describe('every modifier in espresso_rules.json', () => {
  for (const m of defaultRules.esp.modifiers) {
    it(`${m.id} adds exactly its own values`, () => {
      const bean = beanFor(m.when);
      expect(modifierApplies(m.when, bean)).toBe(true);
      const withIt = features(bean);
      const withoutIt = features(bean, withoutModifier(m.id));
      expect(withIt.trace.map((t) => t.rule_id)).toContain(m.id);
      expect(withIt.grind - withoutIt.grind).toBeCloseTo(m.grind_steps);
      expect(withIt.temp - withoutIt.temp).toBeCloseTo(m.temp_c);
      expect(withIt.ratio - withoutIt.ratio).toBeCloseTo(m.ratio);
      expect(withIt.dose - withoutIt.dose).toBeCloseTo(m.dose_g);
    });
  }
});

describe('a rule condition the engine does not know', () => {
  const unknown = { variety: 'geisha' } as unknown as ModifierWhen;

  it('throws even when a known condition in the same rule does not match', () => {
    const when = { process: 'natural', ...unknown };
    expect(() => modifierApplies(when, beanFor({ process: 'washed' }))).toThrow(/"variety".*needs to support it first/);
  });
  it('stops features() instead of applying the rule to every bag', () => {
    const { esp } = defaultRules;
    const geisha = { ...esp.modifiers[0], id: 'geisha', when: unknown };
    const rules: Rules = { ...defaultRules, esp: { ...esp, modifiers: [...esp.modifiers, geisha] } };
    expect(() => features(beanFor({ process: 'washed' }), rules)).toThrow(/"variety"/);
  });
});

describe('overlap damping', () => {
  it('halves altitude nudges when the roast level is printed (confidence 0.9)', () => {
    const printed = features({ ...beanFor({ altitude_band: 'high' }), roast_confidence: 0.9 });
    const guessed = features(beanFor({ altitude_band: 'high' }));
    expect(guessed.grind).toBeCloseTo(-1);
    expect(printed.grind).toBeCloseTo(-0.5);
  });
  it('halves process temperature and ratio nudges', () => {
    const printed = features({ ...beanFor({ process: 'experimental' }), roast_confidence: 0.9 });
    expect(printed.temp).toBeCloseTo(93 - 1);
    expect(printed.ratio).toBeCloseTo(2.0 - 0.1);
    expect(printed.grind).toBeCloseTo(1); // grind is not damped
  });
});

describe('the overlap damping trace', () => {
  const ids = (b: FeatureBean) => features(b).trace.map((t) => t.rule_id);
  it('appears only when a nudge was really halved', () => {
    expect(ids({ ...beanFor({ process: 'natural' }), roast_confidence: 0.9 })).toContain('overlap_damping');
    expect(ids(beanFor({ process: 'natural' }))).not.toContain('overlap_damping');
    expect(ids({ ...beanFor({ process: 'washed' }), roast_confidence: 0.9 })).not.toContain('overlap_damping');
  });
});

describe('aging in features', () => {
  it('adds the aging drift and dose bump for an old bag', () => {
    const f = features({ roast_class: 'medium', roast_confidence: 0.9, effective_age_days: 50 });
    expect(f.trace.map((t) => t.rule_id)).toContain('aging_model');
    expect(f.grind).toBeCloseTo(-(50 - 21) / 14);
    expect(f.dose).toBeCloseTo(0.5);
  });
});
