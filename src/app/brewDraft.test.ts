import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNDO_MS } from '../config';
import type { Recommendation } from '../engine';
import { brew } from '../storage/testData';
import type { Bag } from '../storage/types';
import {
  answersFromBrew, answersFromBrewDraft, dropBrewDraft, droppedBrewDraft, isBrewing, isUnsavedBrew, keepBrewing, readBrewDraft, resetBrew, saveBrewDraft, startBrew, stopBrew, totalSeconds,
  type BrewAnswers, type BrewDraft,
} from './brewDraft';
import { dropDraft, droppedDraft, type ShotDraft } from './shotDraft';

const draft: BrewDraft = {
  bag_id: 'bag', recipe_id: 'hoffmann_switch', plan: { dose_g: 15, water_g: 250, water_temp_c: 94, grind_setting: 9.4 },
  recommendation: { filter: { grind_rpm: 1100 } } as Recommendation, started_at: null, total_time_s: null,
};
const T0 = 1_000_000;
const bags = [{ id: 'bag' } as Bag];

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the brew timer', () => {
  it('counts whole seconds from the first pour until it has drained', () => {
    expect(stopBrew(startBrew(draft, T0), T0 + 212_400)).toMatchObject({ total_time_s: 212 });
  });
  it('is running only in between', () => {
    const running = startBrew(draft, T0);
    expect([draft, running, stopBrew(running, T0 + 200_000), resetBrew(running)].map(isBrewing)).toEqual([false, true, false, false]);
  });
  it('runs on from the same start after a stop by mistake', () => {
    const stopped = stopBrew(startBrew(draft, T0), T0 + 140_000);
    const typed = { ...answersFromBrewDraft(stopped), extraction: 1, drawdown: null };
    const again = keepBrewing({ ...stopped, answers: typed });
    expect(isBrewing(again)).toBe(true);
    expect(answersFromBrewDraft(stopBrew(again, T0 + 230_000))).toMatchObject({ minutes: '3', seconds: '50', extraction: 1 });
  });
});

describe('the brew form answers', () => {
  it('start from the recipe and the timer, and leave the taste to K', () => {
    expect(answersFromBrewDraft(stopBrew(startBrew(draft, T0), T0 + 212_000))).toEqual({
      minutes: '3', seconds: '32', drawdown: null, dose_g: '15', water_g: '250', water_temp_c: '94', grind_setting: '9.4', grind_rpm: '1100', notes: '', extraction: null, strength: null, flags: [],
    });
  });
  it('use the grind K set by sliding the dial', () => {
    expect(answersFromBrewDraft({ ...draft, grind_setting: 9.15 }).grind_setting).toBe('9.15');
  });
  it('have no time when K did not use the timer', () => {
    expect(answersFromBrewDraft(draft)).toMatchObject({ minutes: '', seconds: '' });
  });
  it('come back as they were left', () => {
    const answers = { ...answersFromBrewDraft(draft), minutes: '4', strength: -1 };
    saveBrewDraft({ ...draft, answers });
    expect(answersFromBrewDraft(readBrewDraft(bags)!)).toEqual(answers);
  });
  it('have no time once K cleared the timer\'s', () => {
    const stopped = stopBrew(startBrew(draft, T0), T0 + 212_000);
    saveBrewDraft({ ...stopped, answers: { ...answersFromBrewDraft(stopped), minutes: '', seconds: '' } });
    const back = answersFromBrewDraft(readBrewDraft(bags)!);
    expect(back).toMatchObject({ minutes: '', seconds: '' });
    expect(totalSeconds(back)).toBeNull();
  });
  it('can be read back from a saved brew', () => {
    const saved = brew({ total_time_s: 245, drawdown: 'slow', notes: 'cloudy', taste: { extraction: 1, strength: -1, flags: ['drying'] } });
    expect(answersFromBrew(saved)).toEqual({
      minutes: '4', seconds: '5', drawdown: 'slow', dose_g: '15', water_g: '250', water_temp_c: '96', grind_setting: '9.1', grind_rpm: '1100', notes: 'cloudy', extraction: 1, strength: -1, flags: ['drying'],
    });
    expect(answersFromBrew(brew({ total_time_s: null, grind_rpm: undefined }))).toMatchObject({ minutes: '', seconds: '', grind_rpm: '' });
  });
  it.each<[string, string, number | null]>([['3', '32', 212], ['', '212', 212], ['4', '', 240], ['', '', null], ['3', 'x', NaN], ['x', '10', NaN]])('reads %s min %s s as %s', (minutes, seconds, want) => {
    expect(totalSeconds({ minutes, seconds })).toBe(want);
  });
});

describe('an unsaved brew', () => {
  it('is worth keeping once it was timed or has an answer', () => {
    const opened = { ...draft, answers: answersFromBrewDraft(draft) };
    expect([null, draft, opened].map(isUnsavedBrew)).toEqual([false, false, false]);
    expect(isUnsavedBrew(startBrew(draft, T0))).toBe(true);
    for (const answer of [{ extraction: 0 }, { strength: 1 }, { flags: ['stale' as const] }, { drawdown: 'fast' as const }, { notes: 'x' }, { seconds: '200' }]) {
      expect(isUnsavedBrew({ ...opened, answers: { ...opened.answers, ...answer } }), JSON.stringify(answer)).toBe(true);
    }
  });
  it.each<Partial<BrewAnswers>>([{ dose_g: '16' }, { water_g: '240' }, { water_temp_c: '92' }, { grind_setting: '9' }, { grind_rpm: '1000' }, { grind_rpm: '' }])('is worth keeping when only %o changed', (change) => {
    const answers = answersFromBrewDraft(draft);
    expect(isUnsavedBrew({ ...draft, answers: { ...answers, ...change } })).toBe(true);
    expect(isUnsavedBrew({ ...draft, answers: { ...answers, ...change, ...answers } })).toBe(false); // changed back
  });
  it('is left out when another version of the app kept it without its recipe', () => {
    for (const broken of [{ bag_id: 'bag' }, { ...draft, plan: null }, { ...draft, recommendation: {} }]) {
      localStorage.setItem('coffee-brew-draft', JSON.stringify(broken));
      expect(readBrewDraft(bags), JSON.stringify(broken)).toBeNull();
    }
  });
  it('can be brought back for a few seconds after Cancel', () => {
    vi.useFakeTimers();
    saveBrewDraft(startBrew(draft, T0));
    dropBrewDraft(startBrew(draft, T0));
    expect(readBrewDraft(bags)).toBeNull();
    expect(droppedBrewDraft()).toMatchObject({ started_at: T0 });
    vi.advanceTimersByTime(UNDO_MS);
    expect(droppedBrewDraft()).toBeNull();
  });
  it('takes the place of a shot cancelled just before, so Undo is about the last one', () => {
    dropDraft({ bag_id: 'bag' } as ShotDraft);
    dropBrewDraft(startBrew(draft, T0));
    expect([droppedDraft(), droppedBrewDraft()?.started_at]).toEqual([null, T0]);
  });
  it('is kept apart from an unsaved shot', () => {
    saveBrewDraft(draft);
    expect(localStorage.getItem('coffee-shot-draft')).toBeNull();
    expect(readBrewDraft([])).toBeNull(); // its bag is gone
  });
});
