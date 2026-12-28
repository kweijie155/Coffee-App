import { describe, expect, it } from 'vitest';
import { DRINK_TYPES, yieldLimits, type DrinkType } from '../engine';
import { defaultSettings } from '../storage/db';
import { bag, bean, logData, shot } from '../storage/testData';
import type { AppEvent, Bean, Shot } from '../storage/types';
import { buildLog, currentLog, recipeFor } from './learning';
import { dialedShot, nextShot } from './plan';
import { sessionState } from './session';

const now = new Date('2026-12-22T09:30:00');
const settings = { ...defaultSettings, basket_rated_g: 18 };
const logOf = (shots: Shot[], b: Bean = bean()) => buildLog(logData({ settings, shots, beans: [b] }));
function next(shots: Shot[], drink: DrinkType = 'straight', b: Bean = bean(), warmup: number | null = 45, when = now, inBag = bag(), chirp: number | null = null, basket = 18) {
  const { rec, learning } = recipeFor(buildLog(logData({ settings: { ...settings, basket_rated_g: basket }, shots, beans: [b], bags: [inBag] })), inBag, b, when);
  return nextShot(rec, learning, drink, b.roast_class_resolved, warmup, chirp, basket);
}
const taste = (extraction: number, strength = 0) => ({ extraction, strength, flags: [], tasted_in: 'straight' as const });
const medium = bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false } });
const plan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' as const };
const mediumShot = (c: Partial<Shot>) => shot({ plan, yield_g: 36, time_s: 27, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard', ...c });

describe('nextShot', () => {
  it('starts from the recipe on a new bag', () => {
    // 1.5, not the golden 1.55: at 21 days in a 30 °C kitchen this bag has aged.
    expect(next([])).toMatchObject({ plan: { dose_g: 18, yield_g: 45, grind_setting: 1.5, tca_preset: 3, flush_level: 'hot' }, yield_range_g: [43, 47], time_window_s: [29.5, 34.5], after: null });
  });
  it('follows the last suggestion', () => {
    const r = next([mediumShot({ time_s: 22, taste: taste(-1) })], 'straight', medium);
    expect(r.after?.title).toBe('Grind 2 steps finer');
    expect(r.plan).toEqual({ ...plan, grind_setting: 1.6 });
  });
  it('uses the shots in time order, however they are stored', () => {
    const old = mediumShot({ id: 'old', timestamp: '2026-12-19T01:00:00Z', time_s: 22, taste: taste(-1) });
    const recent = mediumShot({ id: 'new', timestamp: '2026-12-20T01:00:00Z', grind_setting: 1.6 });
    expect(next([recent, old], 'straight', medium).after?.kind).toBe('dialed');
  });
  it('aims for the drink\'s own yield', () => {
    expect(next([], 'flat_white', medium).plan.yield_g).toBe(32);
    expect(next([], 'latte').plan).toMatchObject({ yield_g: 39, flush_level: 'hot' }); // a light roast in milk
  });
  it('does not let a flat white shorten the next straight shot', () => {
    const milk = mediumShot({ drink_type: 'flat_white', plan: { ...plan, yield_g: 32 }, yield_g: 32, time_s: 25, taste: taste(0) });
    expect(next([milk], 'flat_white', medium).plan.yield_g).toBe(32);
    expect(next([milk], 'straight', medium).plan.yield_g).toBe(36);
  });
  it('carries a longer ratio over to other drinks', () => {
    const sour = mediumShot({ taste: taste(-1) }); // in time but sour: ratio +0.25
    expect(next([sour], 'straight', medium).plan.yield_g).toBe(40);
    expect(next([sour], 'straight', medium).headline).toBe('Pull a longer shot: 40 g in the cup');
    expect(next([sour], 'flat_white', medium).headline).toBe('Pull a longer shot: 36 g in the cup');
    expect(next([sour], 'flat_white', medium).plan.yield_g).toBe(36); // 18 x (1.8 + 40/18 - 2) = 36.4
  });
  it('says on the card that another preset has to wait until the machine is switched on again', () => {
    const hot = { ...plan, flush_level: 'hot' as const };
    const at = (i: number, c: Partial<Shot>) => mediumShot({ id: `s${i}`, timestamp: `2026-12-20T0${i}:00:00Z`, taste: taste(-1), ...c });
    const longer = { ...hot, yield_g: 40 };
    const r = next([at(1, { ...hot, plan: hot }), at(2, { ...longer, plan: longer, time_s: 29 })], 'straight', medium);
    expect(r).toMatchObject({ headline: 'Brew one step hotter: preset 3, flush level hot', plan: { tca_preset: 3, flush_level: 'hot' } });
    expect(r.note).toBe("Set preset 3 the next time you switch the machine on. It can't be changed while the machine is running, so keep preset 2 until then.");
    // Another flush level needs no such note.
    expect(next([at(1, {}), at(2, { plan: { ...plan, yield_g: 40 }, yield_g: 40, time_s: 29 })], 'straight', medium)).toMatchObject({ headline: 'Brew one step hotter: flush level hot', note: null });
  });
  it('drops a hot flush that only the milk drink asked for', () => {
    const natural = bean({ process_normalised: 'natural', altitude_masl: { min: null, max: null, defaulted_from_origin: false } });
    const start = next([], 'straight', natural).plan;
    const milk = shot({ drink_type: 'latte', plan: { ...start, yield_g: 39, flush_level: 'hot' }, yield_g: 39, flush_level: 'hot', tca_preset: start.tca_preset, grind_setting: start.grind_setting });
    expect(next([milk], 'straight', natural).plan.flush_level).toBe(start.flush_level);
    expect(start.flush_level).not.toBe('hot');
  });
  it('keeps a cooler step for a light roast in milk', () => {
    // Bitter three times: grind coarser, brew cooler, then the next change must
    // not put the drink's usual hot flush back.
    const start = next([], 'flat_white').plan;
    expect(start).toMatchObject({ tca_preset: 3, flush_level: 'hot' });
    const cooler = { ...start, flush_level: 'standard' as const };
    const s = shot({ drink_type: 'flat_white', plan: cooler, ...cooler, time_s: 40, taste: taste(1) });
    const r = next([s], 'flat_white');
    expect(r.after?.variable).toBe('grind');
    expect(r.plan).toEqual(r.after?.next);
    expect(r.plan.flush_level).toBe('standard');
    expect(next([s], 'straight').plan.flush_level).toBe('standard');
    const straight = shot({ plan: { ...cooler, yield_g: 45 }, ...cooler, yield_g: 45, time_s: 40, taste: taste(1) });
    expect(next([straight], 'flat_white').plan.flush_level).toBe('standard');
  });
  it('uses preset 4 only with a cool flush on a warm machine', () => {
    const veryLight = bean({ roast_class_resolved: 'very_light' });
    const p4 = { ...next([], 'straight', veryLight).plan, tca_preset: 4, flush_level: 'cool' as const };
    const s = shot({ plan: p4, ...p4, time_s: 32, warmup_minutes: 45, taste: taste(0) });
    expect(next([s], 'straight', veryLight, 45)).toMatchObject({ plan: { tca_preset: 4, flush_level: 'cool' }, note: null });
    expect(next([s], 'flat_white', veryLight, 45).plan).toMatchObject({ tca_preset: 4, flush_level: 'cool' });
    for (const warmup of [null, 39]) {
      const cold = next([s], 'straight', veryLight, warmup);
      expect(cold.plan).toMatchObject({ tca_preset: 3, flush_level: 'hot' });
      expect(cold.note).toMatch(/preset 4.*40 min/i);
    }
  });
  it('keeps the yield inside the recipe limits when the drink changes', () => {
    const short = mediumShot({ plan: { ...plan, yield_g: 27 }, yield_g: 27, time_s: 23 });
    expect(next([short], 'flat_white', medium).plan.yield_g).toBe(27); // 1:1.5
    expect(next([short], 'iced_latte', medium).plan.yield_g).toBe(27);
    const long = mediumShot({ drink_type: 'flat_white', plan: { ...plan, yield_g: 57 }, yield_g: 57, time_s: 34 });
    expect(next([long], 'straight', medium).plan.yield_g).toBe(57); // 1:3.2
  });
  it('finds the last dialed shot', () => {
    const good = mediumShot({ id: 'good', timestamp: '2026-12-19T01:00:00Z' });
    const bad = mediumShot({ id: 'bad', timestamp: '2026-12-20T01:00:00Z', taste: taste(1) });
    expect(dialedShot(currentLog(logOf([bad, good], medium), 'g1'))?.id).toBe('good');
    expect(dialedShot(currentLog(logOf([bad], medium), 'g1'))).toBeNull();
  });
});

describe('the same recipe later in the bag', () => {
  // Roasted on 1 December and kept at 30 °C, so a day counts for 1.44 days.
  const on = (day: string) => new Date(`${day}T09:30:00`);
  const balanced = mediumShot({ timestamp: '2026-12-15T01:00:00Z' }); // 14 days, or 20.2 at 21 °C
  const sour = mediumShot({ timestamp: '2026-12-15T01:00:00Z', time_s: 22, taste: taste(-1) });

  it('goes finer as the beans age, and says so', () => {
    // 28 days is 40.4 effective days: (40.4 - 21) / 14 = 1.4 steps finer.
    const r = next([balanced], 'straight', medium, 45, on('2026-12-29'));
    expect(r.plan).toEqual({ ...plan, grind_setting: 1.65 });
    expect(r.headline).toBe('Dialed in: 1.5 steps finer');
    expect(r.drift).toBe('The beans are 14\u00a0days older now.');
    expect(next([balanced], 'straight', medium, 45, on('2026-12-16'))).toMatchObject({ plan, drift: null, headline: 'Dialed in: repeat this' });
  });
  it('adds half a gram after day 42, and keeps the ratio', () => {
    // 30 days is 43.2 effective days.
    const r = next([balanced], 'straight', medium, 45, on('2026-12-31'));
    expect(r.plan).toMatchObject({ dose_g: 18.5, yield_g: 37 });
    expect(r.headline).toBe('Dialed in: 1.5 steps finer, 0.5 g more coffee');
  });
  it('leaves age out while the bag is still being dialed in', () => {
    expect(next([sour], 'straight', medium, 45, on('2026-12-31'))).toMatchObject({ plan: { ...plan, grind_setting: 1.6 }, drift: null });
  });
  it('goes 2 steps coarser once the beans are frozen, whatever the last shot tasted like', () => {
    const frozen = bag({ status: 'frozen', freezer: [{ in: '2026-12-16', out: null }] });
    const after = next([sour], 'straight', medium, 45, on('2026-12-17'), frozen);
    expect(after.plan.grind_setting).toBe(1.8);
    // The headline is about the number under it: 1.80, as for the last shot.
    expect(after).toMatchObject({ headline: 'Keep the grind as it is', drift: '2 steps finer for the taste, 2 steps coarser because the beans are frozen now.' });
    const bitter = mediumShot({ timestamp: '2026-12-15T01:00:00Z', time_s: 35, taste: taste(1) });
    const more = next([bitter], 'straight', medium, 45, on('2026-12-17'), frozen);
    expect(more).toMatchObject({ headline: 'Grind 4 steps coarser', drift: '2 steps coarser for the taste, 2 steps coarser because the beans are frozen now.' });
    const longer = next([mediumShot({ timestamp: '2026-12-15T01:00:00Z', taste: taste(-1) })], 'straight', medium, 45, on('2026-12-17'), frozen);
    expect(longer).toMatchObject({ headline: 'Pull a longer shot: 40 g in the cup', drift: 'Also 2 steps coarser, because the beans are frozen now.' });
    expect(next([balanced], 'straight', medium, 45, on('2026-12-17'), frozen).plan.grind_setting).toBe(2);
  });
  it('never blames the freezer for beans that were not in it', () => {
    const light = bean(); // its offsets don't add up to round numbers
    for (let day = 1; day <= 28; day++) {
      const inBag = bag({ roast_date: `2026-11-${String(day).padStart(2, '0')}` });
      expect(next([mediumShot({ timestamp: '2026-12-15T01:00:00Z' })], 'straight', light, 45, on('2026-12-22'), inBag).drift ?? '').not.toMatch(/frozen/);
    }
  });
  it('names the freezer when that is what moved the recipe', () => {
    const frozen = bag({ status: 'frozen', freezer: [{ in: '2026-12-16', out: null }] });
    expect(next([balanced], 'straight', medium, 45, on('2026-12-17'), frozen)).toMatchObject({ headline: 'Dialed in: 2 steps coarser', drift: 'The beans are frozen now.' });
  });
  it('leaves a setting between two marks alone when nothing moved', () => {
    expect(next([{ ...balanced, grind_setting: 1.72 }], 'straight', medium, 45, on('2026-12-15'))).toMatchObject({ plan: { grind_setting: 1.72 }, drift: null });
    expect(next([{ ...balanced, grind_setting: 1.72, taste: taste(-1) }], 'straight', medium, 45, on('2026-12-15')).plan).toMatchObject({ grind_setting: 1.72, yield_g: 40 });
  });
  it('does not go finer than the chirp point allows', () => {
    expect(next([balanced], 'straight', medium, 45, on('2026-12-29'), bag(), 1.42).plan.grind_setting).toBe(1.75);
  });
  it('keeps the time window of the balanced shot', () => {
    const slow = { ...balanced, time_s: 31.5 }; // 4 s past the middle of 25-30 s
    expect(next([slow], 'straight', medium, 45, on('2026-12-16')).time_window_s).toEqual([29, 34]);
  });
});

// Hundreds of made-up bags, some with suggestions followed and some ignored. The
// random numbers are the same on every run, so a failure can be repeated.
describe('a dose outside the basket limits', () => {
  const inBasket = (shots: Shot[], basket: number) => next(shots, 'straight', medium, 45, now, bag({ roast_date: '2026-12-15' }), null, basket);
  it('comes down when the coin test gave a smaller size', () => {
    const r = inBasket([mediumShot({})], 16);
    expect(r).toMatchObject({ plan: { ...plan, dose_g: 17, yield_g: 34 }, headline: 'Use 17 g of coffee' });
    expect(r.drift).toBe('Your basket takes 15-17\u00a0g. The yield follows the dose.');
  });
  it('goes up when the basket turned out larger', () => {
    expect(inBasket([mediumShot({})], 20).plan).toMatchObject({ dose_g: 19, yield_g: 38 });
  });
  it('changes only the dose, and leaves the suggestion for the next taste', () => {
    const sour = mediumShot({ time_s: 22, taste: taste(-1) });
    expect(inBasket([sour], 18).plan.grind_setting).toBe(1.6);
    expect(inBasket([sour], 16).plan).toEqual({ ...plan, dose_g: 17, yield_g: 34 });
  });
  it('is not repeated when K dosed too much by hand', () => {
    expect(inBasket([mediumShot({ dose_g: 20.5, yield_g: 41 })], 18).plan).toMatchObject({ dose_g: 19, yield_g: 38 });
  });
  it('is left alone inside them', () => {
    expect(inBasket([mediumShot({ dose_g: 18.6, yield_g: 37 })], 18)).toMatchObject({ plan: { dose_g: 18.6, yield_g: 37 }, headline: 'Dialed in: repeat this' });
  });
});

describe('any run of shots', () => {
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  it('keeps the guardrails and changes one setting at a time', () => {
    for (let run = 0; run < 400; run++) {
      const b = bean({
        roast_class_resolved: pick(['very_light', 'light', 'medium', 'dark'] as const),
        process_normalised: pick(['washed', 'natural'] as const),
        origin_country: pick(['Ethiopia', 'Brazil']),
      });
      const shots: Shot[] = [];
      for (let i = 0; i < 8; i++) {
        const drink = random() < 0.6 && shots.length ? shots.at(-1)!.drink_type : pick(DRINK_TYPES);
        const warmup = pick([null, 20, 45]);
        const r = next(shots, drink, b, warmup);
        const where = `run ${run}, shot ${i + 1}, ${b.roast_class_resolved}, ${drink}: ${JSON.stringify(r.plan)} after ${JSON.stringify(shots.at(-1))}`;
        const last = shots.at(-1);

        if (r.plan.tca_preset === 4) expect([r.plan.flush_level, b.roast_class_resolved, warmup], where).toEqual(['cool', 'very_light', 45]);
        const [low, high] = yieldLimits(r.plan.dose_g);
        // A balanced shot is repeated as it was, whatever its ratio.
        if (r.after?.kind !== 'dialed' && last?.plan.yield_g !== r.plan.yield_g) {
          expect(r.plan.yield_g, where).toBeGreaterThanOrEqual(low);
          expect(r.plan.yield_g, where).toBeLessThanOrEqual(high);
        }
        if (last && r.after && last.drink_type === drink && (r.note === null || r.note === r.after.note)) {
          expect(r.plan, where).toEqual(r.after.next); // Dial in agrees with the suggestion screen
          if (r.after.note === null) {
            const changed = [
              r.plan.grind_setting !== last.grind_setting && 'grind',
              (r.plan.tca_preset !== last.tca_preset || r.plan.flush_level !== last.flush_level) && 'temperature',
            ].filter(Boolean);
            expect(changed, where).toEqual(changed.length ? [r.after.variable] : []);
          }
        }

        const followed = random() < 0.75;
        const used = followed || !last ? r.plan : { ...r.plan, grind_setting: last.grind_setting, tca_preset: last.tca_preset, flush_level: last.flush_level };
        shots.push(shot({
          id: `s${i}`, timestamp: new Date(now.getTime() - (20 - i) * 3_600_000).toISOString(), drink_type: drink, plan: r.plan, ...used,
          yield_g: r.plan.yield_g + pick([-2, 0, 0, 1, 2]), time_s: pick([18, 24, 28, 31, 36, 42]), warmup_minutes: warmup,
          taste: { extraction: pick([-2, -1, 0, 1, 2]), strength: pick([-1, 0, 0, 1]), flags: random() < 0.15 ? [pick(['drying', 'vegetal', 'salty', 'harsh'] as const)] : [], tasted_in: 'straight' },
        }));
      }
    }
  });
});

describe('sessionState', () => {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  const s = (minutesAgo: number, drink_type: DrinkType = 'straight') => ({ timestamp: at(minutesAgo), drink_type });
  const e = (type: AppEvent['type'], minutesAgo: number): AppEvent => ({ id: `${type}${minutesAgo}`, type, at: at(minutesAgo) });

  it('counts warm-up minutes from Machine on until Machine off', () => {
    expect(sessionState([], [e('machine_on', 12)], now).warmupMinutes).toBe(12);
    expect(sessionState([], [e('machine_on', 50), e('machine_off', 5)], now).warmupMinutes).toBeNull();
    expect(sessionState([], [e('machine_on', 60 * 24)], now).warmupMinutes).toBeNull(); // forgotten yesterday
  });
  it('groups shots into a session, ending at a 60 minute gap', () => {
    expect(sessionState([s(4), s(20, 'latte'), s(70), s(200)], [], now)).toMatchObject({ nextShotIndex: 4, milkDrinksBefore: 1, minutesSinceShot: 4, lastWasMilkDrink: false });
    expect(sessionState([s(61)], [], now)).toMatchObject({ nextShotIndex: 1, minutesSinceShot: null });
  });
  it('starts a new session at Machine on', () => {
    expect(sessionState([s(30)], [e('machine_on', 10)], now)).toMatchObject({ nextShotIndex: 1, minutesSinceShot: null });
    expect(sessionState([s(5)], [e('machine_on', 40)], now)).toMatchObject({ nextShotIndex: 2, minutesSinceShot: 5 });
  });
  it('knows when the last drink needed steamed milk', () => {
    expect(sessionState([s(3, 'flat_white')], [], now).lastWasMilkDrink).toBe(true);
    expect(sessionState([s(3, 'iced_latte')], [], now).lastWasMilkDrink).toBe(false);
  });
});
