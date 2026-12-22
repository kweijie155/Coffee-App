import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNDO_MS } from '../config';
import type { Recommendation, ShotPlan } from '../engine';
import type { Bag } from '../storage/types';
import { answersFromDraft, dropDraft, droppedDraft, isTiming, isUnsaved, keepTiming, markDrip, readDraft, resetTimer, saveDraft, startShot, stopShot, type ShotDraft } from './shotDraft';

const settings = { feed_method: 'slow', espresso_rpm: 1000 } as const;
const draft: ShotDraft = {
  bag_id: 'bag', drink: 'flat_white',
  plan: { dose_g: 18, yield_g: 36, grind_setting: 5.2, tca_preset: 2, flush_level: 'standard' } as unknown as ShotPlan,
  yield_range_g: [34, 38], time_window_s: [25, 30], recommendation: {} as Recommendation,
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
    const answers = { ...answersFromDraft(stopped, settings), yield_g: '20' };
    const again = keepTiming({ ...stopped, answers });
    expect(isTiming(again)).toBe(true);
    expect(answersFromDraft(stopShot(again, T0 + 27_000), settings)).toMatchObject({ yield_g: '20', time_s: '27' });
  });
});

describe('the form answers', () => {
  it('start from the recipe and the timer, and leave the yield and taste empty', () => {
    const a = answersFromDraft(stopShot(startShot(draft, T0), T0 + 27_300), settings);
    expect(a).toMatchObject({ yield_g: '', extraction: null, strength: null, time_s: '27.3', dose_g: '18', grind_setting: '5.2', tasted_in: 'milk' });
  });
  it('use the grind K set by sliding the dial, not the recipe\'s', () => {
    expect(answersFromDraft({ ...draft, grind_setting: 5.45 }, settings).grind_setting).toBe('5.45');
  });
  it('come back as they were left', () => {
    const answers = { ...answersFromDraft(draft, settings), yield_g: '35', time_s: '26', extraction: -1 };
    saveDraft({ ...draft, answers });
    const back = readDraft([{ id: 'bag' } as Bag])!;
    expect(answersFromDraft(back, settings)).toEqual(answers);
  });
  it('are thrown away by a new shot', () => {
    const answers = { ...answersFromDraft(draft, settings), yield_g: '35' };
    expect(startShot({ ...draft, answers }, T0).answers).toBeUndefined();
  });
  it('count as unsaved work only once something was timed or given', () => {
    const answers = answersFromDraft(draft, settings);
    expect(isUnsaved(null)).toBe(false);
    expect(isUnsaved({ ...draft, answers })).toBe(false);
    expect(isUnsaved({ ...draft, answers: { ...answers, extraction: 0 } })).toBe(true);
    expect(isUnsaved({ ...draft, answers: { ...answers, yield_g: '35' } })).toBe(true);
    expect(isUnsaved(startShot(draft, T0))).toBe(true);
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
