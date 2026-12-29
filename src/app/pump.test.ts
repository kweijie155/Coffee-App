import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { pumpEar, type Heard } from './pump';

const BEAT = defaultRules.gear.machine.pump_sound.strokes_per_s;
const RATE = 16_000;

// Made-up sounds, the same on every run. How loud each one is, is in decibels.
function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
}
type Sound = Float32Array;
type Ring = [hz: number, gone: number]; // something that rings when it is hit, and how soon it is quiet (s)
const quiet = (seconds: number, rate = RATE) => new Float32Array(Math.round(seconds * rate));

// Hits, and how each one rings. next: how long until the next hit.
function hits(seconds: number, from: number, to: number, next: (t: number) => number, rings: Ring[], rate = RATE, uneven = 0.1): Sound {
  const out = quiet(seconds, rate);
  const roll = dice(11);
  for (let t = from; t < to; t += next(t)) {
    const start = Math.round(t * rate);
    const hard = 1 + uneven * roll();
    for (let i = 0; i < 0.06 * rate && start + i < out.length; i++) {
      const s = i / rate;
      for (const [hz, gone] of rings) out[start + i]! += hard * Math.sin(2 * Math.PI * hz * s) * Math.exp(-s / gone);
    }
  }
  return out;
}
// Rushing: water, steam, a room. soft: 0 is a hiss, 0.98 a rumble.
function rush(seconds: number, soft: number, from = 0, to = seconds, rate = RATE): Sound {
  const out = quiet(seconds, rate);
  const roll = dice(23);
  let last = 0;
  for (let i = Math.round(from * rate); i < Math.min(out.length, Math.round(to * rate)); i++) out[i] = last = soft * last + (1 - soft) * roll();
  return out;
}
// Notes that die away, with overtones.
function notes(seconds: number, played: { hz: number; at: number; long: number }[]): Sound {
  const out = quiet(seconds);
  for (const { hz, at, long } of played) {
    for (let i = Math.round(at * RATE); i < Math.min(out.length, (at + long) * RATE); i++) {
      const s = i / RATE - at;
      for (let n = 1; n <= 10; n++) out[i]! += (Math.sin(2 * Math.PI * hz * n * s) / n) * Math.exp(-s / 2);
    }
  }
  return out;
}
function level(sound: Sound, db: number): Sound {
  let sum = 0;
  let n = 0;
  for (const x of sound) if (x !== 0) (sum += x * x), n++;
  const by = n ? 10 ** (db / 20) / Math.sqrt(sum / n) : 0;
  return sound.map((x) => x * by);
}
const mix = (...sounds: Sound[]): Sound => sounds[0]!.map((_, i) => sounds.reduce((sum, s) => sum + s[i]!, 0));

const PUMP: Ring[] = [[130, 0.014], [310, 0.007], [760, 0.003]];
const pump = (seconds: number, from: number, to: number, db = -35, rate = RATE) => level(hits(seconds, from, to, () => 1 / BEAT, PUMP, rate), db);
const room = (seconds: number, db = -60, rate = RATE) => level(rush(seconds, 0.9, 0, seconds, rate), db);
const tap = (seconds: number, db: number, from = 0, to = seconds) => level(rush(seconds, 0.6, from, to), db);
// A held voice: a pitch, through a throat and a mouth.
const voice = (seconds: number, pitch: (t: number) => number, db: number) => level(hits(seconds, 0.3, seconds, (t) => 1 / pitch(t), [[180, 0.01], [520, 0.008], [1450, 0.004]]), db);
const talk = (seconds: number, db: number) => voice(seconds, (t) => 118 + 34 * Math.sin(t * 5.1) + 18 * Math.sin(t * 13.7), db);
// Turning at 1000 RPM: 16.7 times a second, with the beans on top.
const grinder = (seconds: number, db: number, from = 0, to = seconds) => mix(level(hits(seconds, from, to, () => 60 / 1000, [[90, 0.03], [420, 0.012], [900, 0.006]], RATE, 0.6), db), level(rush(seconds, 0.7, from, to), db - 3));
const fridge = (seconds: number, db: number) => level(hits(seconds, 0, seconds, () => 1 / 49.2, [[100, 0.03], [200, 0.02]]), db);

// Plays a sound to the ear, the way the microphone's window moves along: 20 times a second.
function play(sound: Sound, rate = RATE, ear = pumpEar(rate, BEAT)): Heard[] {
  const size = 2 ** Math.round(Math.log2(rate * 0.34));
  const heard: Heard[] = [];
  for (let end = size; end <= sound.length; end += Math.round(rate / 20)) {
    const news = ear.hear(sound.subarray(end - size, end), end / rate);
    if (news) heard.push(news);
  }
  return heard;
}
function expectRun(heard: Heard[], from: number, to: number) {
  expect(heard.map((h) => h.what)).toEqual(['on', 'off']);
  expect(Math.abs(heard[0]!.at - from), `starts at ${heard[0]!.at}`).toBeLessThan(0.12);
  expect(Math.abs(heard[1]!.at - to), `stops at ${heard[1]!.at}`).toBeLessThan(0.12);
}

describe('the ear for the pump', () => {
  it('hears when the pump starts and stops', () => {
    expectRun(play(mix(room(9), pump(9, 2.13, 6.41))), 2.13, 6.41);
    expectRun(play(mix(room(9), pump(9, 1.5, 6.98, -50))), 1.5, 6.98); // far away
  });
  it('does so at the rates an iPhone records at', () => {
    for (const rate of [44_100, 48_000]) expectRun(play(mix(room(6, -60, rate), pump(6, 1.6, 4.2, -35, rate)), rate), 1.6, 4.2);
  });
  it('hears it again, as often as it runs', () => {
    expect(play(mix(room(12), pump(12, 1.5, 3), pump(12, 5, 6.5), pump(12, 8, 11))).map((h) => h.what)).toEqual(['on', 'off', 'on', 'off', 'on', 'off']);
  });

  const others: [string, Sound][] = [
    ['a quiet room', room(12)],
    ['running water', mix(room(12), tap(12, -28, 2, 9))],
    ['steam', mix(room(12), level(rush(12, 0.1, 2, 9), -20))],
    ['talking', mix(room(12), talk(12, -30))],
    ['a held note at half the beat, twice it and three times it', mix(room(12), voice(12, (t) => (t < 4 ? BEAT * 2 : t < 8 ? BEAT * 3 : BEAT * 2.5), -30))],
    ['the grinder', mix(room(12), grinder(12, -28, 2, 10))],
    ['the fridge', mix(room(12), fridge(12, -48))],
    ['knocking the puck out', mix(room(12), level(hits(12, 2, 9, () => 0.7, [[110, 0.05], [300, 0.03], [700, 0.02]]), -20))],
    ['music in G, whose lowest note is nearly the beat', mix(room(12), level(notes(12, [0, 2, 4, 6, 8, 10].flatMap((at) => [{ hz: 49, at, long: 1.9 }, { hz: 98, at, long: 1.9 }, { hz: 146.83, at, long: 1.9 }, { hz: 196, at: at + 0.5, long: 1.4 }, { hz: 246.94, at: at + 1, long: 0.9 }])), -28))],
  ];
  it.each(others)('takes %s for something else', (_, sound) => {
    expect(play(sound)).toEqual([]);
  });

  it('hears it over other sounds', () => {
    const run = pump(9, 2.2, 6.6);
    expectRun(play(mix(room(9), tap(9, -33), run)), 2.2, 6.6); // the tap is louder than the pump
    expectRun(play(mix(room(9), talk(9, -38), run)), 2.2, 6.6);
    expectRun(play(mix(room(9), fridge(9, -50), run)), 2.2, 6.6);
  });
  it('knows a pump that was already running', () => {
    // Running when the screen opened, so when it started is unknown.
    const heard = play(mix(room(12), pump(12, 0, 4), pump(12, 7, 10)));
    expectRun(heard, 7, 10);
    // The microphone gives nothing until it is awake. That isn't a quiet room.
    const waking = mix(quiet(13), pump(13, 1, 12));
    expect(play(waking).filter((h) => h.what === 'on')).toEqual([]);
    // Hidden by the tap until that is closed: it didn't start then.
    expect(play(mix(room(9), tap(9, -18, 0, 4), pump(9, 1, 8))).filter((h) => h.what === 'on')).toEqual([]);
  });
  it('knows when it stopped, though the group hisses then', () => {
    expectRun(play(mix(room(12), pump(12, 1.7, 7.3), level(rush(12, 0.3, 7.3, 8.8), -14))), 1.7, 7.3);
  });
  it('waits when something louder hides the pump', () => {
    const steam = level(rush(14, 0.3, 4, 9), -12);
    // Still running after the steam
    expectRun(play(mix(room(14), pump(14, 1.7, 11.2), steam)), 1.7, 11.2);
    // It stopped somewhere in the steam, and nobody can say when.
    const heard = play(mix(room(14), pump(14, 1.7, 7), steam));
    expect(heard.map((h) => h.what)).toEqual(['on', 'lost']);
  });
  it('starts at the lever, not at what came before or after', () => {
    // The portafilter knocks into the group just before
    const knock = level(hits(9, 1.75, 2.1, () => 0.17, [[110, 0.05], [300, 0.03], [700, 0.02]]), -16);
    expectRun(play(mix(room(9), knock, pump(9, 2.2, 6.6))), 2.2, 6.6);
    // Air in the pump: it rattles for its first second, and the beat is hard to make out
    const rattle = level(rush(9, 0.8, 2.2, 3.4), -30);
    const [on] = play(mix(room(9), rattle, pump(9, 2.2, 6.6)));
    expect(on?.what).toBe('on');
    expect(Math.abs(on!.at - 2.2), `starts at ${on!.at}`).toBeLessThan(0.3);
  });
  it('waits when the phone takes the microphone away for a moment', () => {
    const cut = (sound: Sound, from: number, to: number) => sound.map((x, i) => (i > from * RATE && i < to * RATE ? 0 : x));
    expectRun(play(cut(mix(room(12), pump(12, 1.9, 9.1)), 4, 6)), 1.9, 9.1);
    expect(play(cut(mix(room(12), pump(12, 1.9, 5)), 4, 9)).map((h) => h.what)).toEqual(['on', 'lost']);
  });
  it('shows what it hears', () => {
    const ear = pumpEar(RATE, BEAT);
    play(room(2), RATE, ear);
    const still = ear.bars.reduce((a, b) => a + b, 0);
    play(mix(room(3), pump(3, 0, 3)), RATE, ear);
    expect(ear.bars.reduce((a, b) => a + b, 0)).toBeGreaterThan(still + 4);
    for (const bar of ear.bars) expect(bar >= 0 && bar <= 1).toBe(true);
    play(quiet(1), RATE, ear);
    expect(ear.bars.every((bar) => bar === 0)).toBe(true);
  });
  it('says when it knows the room', () => {
    const ear = pumpEar(RATE, BEAT);
    expect(ear.ready).toBe(false);
    play(room(3), RATE, ear);
    expect(ear.ready).toBe(true);
  });
  it('is fine without any sound', () => {
    const ear = pumpEar(RATE, BEAT);
    expect(play(quiet(3), RATE, ear)).toEqual([]);
    expect(ear.ready).toBe(false);
  });
});
