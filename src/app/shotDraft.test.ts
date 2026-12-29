import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNDO_MS } from '../config';
import { defaultRules, type DrinkType, type FeedMethod, type FlushLevel, type Recommendation, type ShotPlan } from '../engine';
import type { Bag } from '../storage/types';
import { answersFromDraft, dropDraft, droppedDraft, hearPump, isTiming, isUnsaved, keepTiming, markDrip, readDraft, resetTimer, saveDraft, startShot, stopShot, type ShotAnswers, type ShotDraft } from './shotDraft';

const draft: ShotDraft = {
  bag_id: 'bag', drink: 'flat_white',
  plan: { dose_g: 18, yield_g: 36, grind_setting: 5.2, tca_preset: 2, flush_level: 'standard' } as unknown as ShotPlan,
  yield_range_g: [34, 38], time_window_s: [25, 30], recommendation: { espresso: { feed_method: 'slow', grind_rpm: 1000 } } as Recommendation,
  lever_up_at: null, time_s: null, first_drip_s: null,
};
const T0 = 1_000_000;

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the timer', () => {
  it('stops at the right time when the first drip was missed', () => {
    const stopped = stopShot(startShot(draft, T0), T0 + 28_040);
    expect(stopped).toMatchObject({ time_s: 28, first_drip_s: null });
  });
  it('keeps the first drip apart from the stop', () => {
    const stopped = stopShot(markDrip(startShot(draft, T0), T0 + 6_500), T0 + 27_300);
    expect(stopped).toMatchObject({ time_s: 27.3, first_drip_s: 6.5 });
  });
  it('is timing only between lever up and lever down', () => {
    const running = startShot(draft, T0);
    expect([draft, running, stopShot(running, T0 + 20_000), resetTimer(running)].map(isTiming)).toEqual([false, true, false, false]);
  });
  it('runs on from the same start after a stop by mistake, and keeps what was typed', () => {
    const stopped = stopShot(startShot(draft, T0), T0 + 12_000);
    const answers = { ...answersFromDraft(stopped), yield_g: '20' };
    const again = keepTiming({ ...stopped, answers });
    expect(isTiming(again)).toBe(true);
    expect(answersFromDraft(stopShot(again, T0 + 27_000))).toMatchObject({ yield_g: '20', time_s: '27' });
  });
  it('runs on with the first drip as the form had it: measured, corrected or left out', () => {
    const stopped = stopShot(markDrip(startShot(draft, T0), T0 + 6_000), T0 + 12_000);
    const after = (first_drip_s: string) => {
      const again = keepTiming({ ...stopped, answers: { ...answersFromDraft(stopped), first_drip_s } });
      return [again.first_drip_s, answersFromDraft(stopShot(again, T0 + 27_000)).first_drip_s];
    };
    expect(after('6')).toEqual([6, '6']);
    expect(after('7.5')).toEqual([7.5, '7.5']);
    expect(after('')).toEqual([null, '']);
  });
  describe('with the sound of the pump', () => {
    const heard = hearPump(draft, 'on', T0)!;
    it('starts and stops by it', () => {
      expect(heard).toMatchObject({ next: 'timing', draft: { lever_up_at: T0 } });
      expect(hearPump(markDrip(heard.draft, T0 + 7_000), 'off', T0 + 28_500)).toMatchObject({ next: 'form', draft: { time_s: 28.5, first_drip_s: 7 } });
    });
    it('starts again after a run too short for a shot: a flush, or the boiler filling up', () => {
      expect(hearPump(heard.draft, 'off', T0 + 6_200)).toMatchObject({ next: 'ready', ran_s: 6.2, draft: { lever_up_at: null, time_s: null } });
      const [shortest] = defaultRules.esp.guardrails.no_sensitivity_update_if_time_s_outside;
      expect(hearPump(heard.draft, 'off', T0 + shortest * 1000)).toMatchObject({ next: 'form' });
    });
    it('believes a tap over its ears', () => {
      const tapped = startShot(draft, T0);
      expect(hearPump(tapped, 'on', T0 + 400)).toBeNull(); // already running
      expect(hearPump(tapped, 'off', T0 + 8_000)).toMatchObject({ next: 'form', draft: { time_s: 8 } }); // a gusher
      expect(hearPump(tapped, 'off', T0 + 500)).toBeNull(); // that was the flush before it
      expect(hearPump(draft, 'off', T0)).toBeNull();
      expect(startShot(resetTimer(heard.draft), T0).by_ear).toBeUndefined();
    });
  });
  it('takes a first drip tapped after a stop by mistake', () => {
    const stopped = stopShot(startShot(draft, T0), T0 + 4_000);
    const again = markDrip(keepTiming({ ...stopped, answers: answersFromDraft(stopped) }), T0 + 7_000);
    expect(answersFromDraft(stopShot(again, T0 + 28_000))).toMatchObject({ first_drip_s: '7', time_s: '28' });
  });
});

describe('the form answers', () => {
  it('start from the recipe and the timer, and leave the yield and taste empty', () => {
    const a = answersFromDraft(stopShot(startShot(draft, T0), T0 + 27_300));
    expect(a).toMatchObject({ yield_g: '', extraction: null, strength: null, time_s: '27.3', dose_g: '18', grind_setting: '5.2', tasted_in: 'milk' });
  });
  it('use the grind K set by sliding the dial, not the recipe\'s', () => {
    expect(answersFromDraft({ ...draft, grind_setting: 5.45 }).grind_setting).toBe('5.45');
  });
  it('come back as they were left', () => {
    const answers = { ...answersFromDraft(draft), yield_g: '35', time_s: '26', extraction: -1 };
    saveDraft({ ...draft, answers });
    const back = readDraft([{ id: 'bag' } as Bag])!;
    expect(answersFromDraft(back)).toEqual(answers);
  });
  it.each(['first_drip_s', 'time_s'] as const)('stay empty when K cleared the timer\'s %s', (field) => {
    const stopped = stopShot(markDrip(startShot(draft, T0), T0 + 6_000), T0 + 27_000);
    saveDraft({ ...stopped, answers: { ...answersFromDraft(stopped), [field]: '' } });
    expect(answersFromDraft(readDraft([{ id: 'bag' } as Bag])!)[field]).toBe('');
  });
  it('are thrown away by a new shot', () => {
    const answers = { ...answersFromDraft(draft), yield_g: '35' };
    expect(startShot({ ...draft, answers }, T0).answers).toBeUndefined();
  });
  it('count as unsaved work only once something was timed or given', () => {
    const answers = answersFromDraft(draft);
    expect(isUnsaved(null)).toBe(false);
    expect(isUnsaved({ ...draft, answers })).toBe(false);
    expect(isUnsaved({ ...draft, answers: { ...answers, extraction: 0 } })).toBe(true);
    expect(isUnsaved({ ...draft, answers: { ...answers, yield_g: '35' } })).toBe(true);
    expect(isUnsaved(startShot(draft, T0))).toBe(true);
  });
  it.each<Partial<ShotAnswers>>([
    { dose_g: '18.4' }, { grind_setting: '5.3' }, { grind_rpm: '900' }, { grind_rpm: '' }, { tca_preset: 3 }, { flush_level: 'hot' as FlushLevel }, { feed_method: 'dump' as FeedMethod },
    { drink: 'latte' as DrinkType }, { tasted_in: 'straight' }, { choked: true }, { notes: 'x' }, { cues: ['spurts'] },
  ])('count as unsaved work when only %o changed', (change) => {
    const answers = answersFromDraft(draft);
    expect(isUnsaved({ ...draft, answers: { ...answers, ...change } })).toBe(true);
    expect(isUnsaved({ ...draft, answers: { ...answers, ...change, ...answers } })).toBe(false); // changed back
  });
});

describe('a draft from another version of the app', () => {
  const bags = [{ id: 'bag' } as Bag];
  const kept = (d: unknown) => { localStorage.setItem('coffee-shot-draft', JSON.stringify(d)); return readDraft(bags); };
  it('is left out when it has no recipe to log against', () => {
    expect(kept(draft)).toEqual(draft);
    for (const broken of [{ bag_id: 'bag' }, { ...draft, plan: undefined }, { ...draft, recommendation: {} }, { ...draft, time_window_s: null }, 7, []]) expect(kept(broken), JSON.stringify(broken)).toBeNull();
  });
  it('gets the answers it misses from the recipe', () => {
    expect(answersFromDraft(kept({ ...draft, answers: { yield_g: '35' } })!)).toEqual({ ...answersFromDraft(draft), yield_g: '35' });
  });
});

describe('a cancelled shot', () => {
  it('can be brought back for a few seconds, and is gone after that', () => {
    vi.useFakeTimers({ now: T0 });
    const running = startShot(draft, T0);
    saveDraft(running);
    dropDraft(running);
    expect(readDraft([{ id: 'bag' } as Bag])).toBeNull();
    expect(droppedDraft()).toEqual(running);
    vi.setSystemTime(T0 + UNDO_MS);
    expect(droppedDraft()).toBeNull();
  });
  it('is forgotten when another shot starts', () => {
    dropDraft(startShot(draft, Date.now()));
    saveDraft(draft);
    expect(droppedDraft()).toBeNull();
  });
});
