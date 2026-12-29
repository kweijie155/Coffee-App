// Hears the pump of the machine, so that the shot timer can start and stop by itself.
//
// A vibratory pump strikes once in every cycle of the mains, 50 times a second in
// Singapore. So its sound has peaks at 100, 150, 200 Hz and so on, as steady as the mains,
// with next to nothing between them. Water rushes at every pitch, a voice or a note has only
// some of these peaks, and a grinder has others in between. None of them keeps five of the
// pump's peaks, with neighbours among them, for as long as it takes to be sure.
//
// The numbers here are about sound, not about coffee. How often the pump strikes is in
// gear.json (pump_sound).

export interface Heard {
  // lost: it stopped while something louder hid it, so nobody can say when.
  what: 'on' | 'off' | 'lost';
  at: number; // in seconds on the microphone's clock. When it happened, not when the ear was sure
}

export interface PumpEar {
  // The last third of a second or so of sound, and when it ended. Best called 20 times a second.
  hear: (samples: Float32Array, end: number) => Heard | null;
  bars: number[]; // for every peak: how far it stands out just now, from 0 to 1
  readonly ready: boolean; // it knows the room, so it can tell when the pump starts
}

const PEAKS = Array.from({ length: 15 }, (_, i) => i + 2); // from 100 to 800 Hz. A phone hears little below
const CLEAR = 5; // a peak has at least this many times the power of what is beside it
const ENOUGH = 5; // clear peaks for a pump...
const PAIRS = 3; // ...and how many of them have a clear one right above them
const FEW = 3; // with no more peaks than this to go by, the pump is hidden
const RISE = 4; // it starts when the peaks have this many times the power they had before
const SURE_S = 0.4; // for this long, before it counts as started or stopped
const BEFORE_S = 0.6; // how long ago "before" was, at least
const BLOCK = 8; // looks in a row that tell how loud it was. A knock is shorter
const BACK_S = 1.5; // the beat can be hard to make out at first, for this long
const KNOCK = 3; // so many times as loud as the pump is something else
const GUESS_S = 3; // hidden for longer than this, the moment it stopped can't be told
const MEMORY_S = 4;
const WAKE_S = 0.3; // a microphone comes up for a moment after its first sound

// One look at the sound. at: the middle of it.
interface Look { at: number; power: number[]; clear: boolean[]; beat: boolean }

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!;
const bump = (i: number, n: number) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n); // up from 0 and down again (Hann)

// The sound with a twelfth of the samples or so: enough for these low pitches, and quick to look at.
function thin(samples: Float32Array, by: number): Float64Array {
  const wide = by * 3;
  const weights = Float64Array.from({ length: wide }, (_, j) => bump(j, wide));
  const n = Math.floor((samples.length - wide) / by) + 1;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (let j = 0; j < wide; j++) x += weights[j]! * samples[i * by + j]!;
    out[i] = x * bump(i, n);
  }
  return out;
}
// How much of one pitch is in it (Goertzel). turn: how far that pitch goes round from one sample to the next.
function powerAt(sound: Float64Array, turn: number): number {
  const c = 2 * Math.cos(turn);
  let a = 0;
  let b = 0;
  for (let i = 0; i < sound.length; i++) {
    const next = sound[i]! + c * a - b;
    b = a;
    a = next;
  }
  return a * a + b * b - c * a * b;
}

export function pumpEar(sampleRate: number, strokes: number): PumpEar {
  const by = Math.max(1, Math.floor(sampleRate / 4000));
  const bars = PEAKS.map(() => 0);
  let awake: number | null = null;
  let looks: Look[] = [];
  // While it runs: how strong each of its peaks usually is, and when it was last heard.
  let run: { usual: Map<number, number>; last: number; stopped: number | null; quietSince: number | null } | null = null;

  function look(samples: Float32Array, end: number): Look & { beside: number[] } {
    const long = samples.length / sampleRate;
    const sound = thin(samples, by);
    const at = (hz: number) => powerAt(sound, (2 * Math.PI * hz * by) / sampleRate);
    const power = PEAKS.map((n) => at(n * strokes));
    // Halfway to the next peak, and at a third: a grinder at 1000 RPM has peaks there.
    const beside = PEAKS.map((n) => sum([-1 / 2, -1 / 3, 1 / 3, 1 / 2].map((part) => at((n + part) * strokes))) / 4 + 1e-12);
    // The peak itself is where it should be, and not a little beside it, like a note in a song.
    const clear = PEAKS.map((n, i) => power[i]! > CLEAR * beside[i]! && power[i]! > Math.max(at(n * strokes - 2 / long), at(n * strokes + 2 / long)));
    PEAKS.forEach((_, i) => (bars[i] = Math.min(1, Math.max(0, Math.log10(power[i]! / beside[i]!) / 2))));
    const beat = clear.filter(Boolean).length >= ENOUGH && clear.filter((c, i) => c && clear[i + 1]).length >= PAIRS;
    return { at: end - long / 2, power, clear, beat, beside };
  }

  // How loud these peaks were, and when that went through a half: the look before it, and
  // how far on the way to the next one. The window lies half over the pump then.
  const loudness = (l: Look, peaks: number[]) => Math.sqrt(sum(peaks.map((i) => l.power[i]!)));
  function crossing(peaks: number[], i: number, half: number): number {
    const [from, to] = [looks[i]!, looks[i + 1] ?? looks[i]!];
    const [a, b] = [loudness(from, peaks), loudness(to, peaks)];
    return from.at + (a === b ? 0 : Math.min(1, Math.max(0, (half - a) / (b - a)))) * (to.at - from.at);
  }

  // How many looks it has of the room, from before what is going on now.
  const known = () => (looks.length ? looks.findLastIndex((l) => l.at <= looks.at(-1)!.at - BEFORE_S) + 1 : 0);

  function starts(now: Look): Heard | null {
    const since = looks.findLastIndex((l) => !l.beat) + 1;
    if (!now.beat || now.at - looks[since]!.at < SURE_S) return null;
    const peaks = PEAKS.map((_, i) => i).filter((i) => now.clear[i]);
    const loud = looks.map((l) => loudness(l, peaks));
    const before = known();
    if (before < BLOCK) return null;
    // The quietest it was in the last seconds. A pump that was there all along was never quieter.
    const was = Math.min(...Array.from({ length: before - BLOCK + 1 }, (_, i) => middle(loud.slice(i, i + BLOCK))));
    const is = middle(loud.slice(-4));
    if (is * is < RISE * was * was) return null;
    // It started when it was half as loud, near the first look with the beat. Before that
    // it may have rattled for a while. Something much louder was a knock.
    const half = (is + was) / 2;
    const rattles = (i: number) => loud[i]! >= half && loud[i]! < KNOCK * is && looks.slice(i - 1, i + 2).some((l) => l.clear.filter(Boolean).length > 1);
    let i = since;
    while (i > 0 && looks[since]!.at - looks[i]!.at < BACK_S && rattles(i)) i--;
    while (i < loud.length - 1 && loud[i + 1]! < half) i++;
    run = { usual: new Map(peaks.map((i) => [i, now.power[i]!])), last: now.at, stopped: null, quietSince: null };
    return { what: 'on', at: crossing(peaks, i, half) };
  }

  function stops(now: Look & { beside: number[] }, r: NonNullable<typeof run>): Heard | null {
    const peaks = [...r.usual.keys()];
    // Which of its peaks would stand out now, and how many of those do?
    const audible = peaks.filter((i) => r.usual.get(i)! > CLEAR * now.beside[i]!);
    const there = audible.filter((i) => now.clear[i] && now.power[i]! > r.usual.get(i)! / 10).length;
    const hidden = audible.length <= FEW;
    if (hidden ? now.beat : there >= FEW && there >= audible.length / 2) {
      now.clear.forEach((c, i) => c && r.usual.set(i, (r.usual.get(i) ?? now.power[i]!) * 0.9 + now.power[i]! * 0.1));
      Object.assign(r, { last: now.at, stopped: null, quietSince: null });
      return null;
    }
    if (r.stopped === null) {
      const loud = looks.map((l) => loudness(l, peaks));
      const end = looks.findLastIndex((l) => l.at <= r.last);
      const half = middle(loud.slice(Math.max(0, end - 3 * BLOCK), Math.max(1, end - BLOCK))) / 2;
      let i = end;
      while (i > 0 && loud[i]! < half) i--;
      r.stopped = end < 0 ? r.last : Math.min(r.last, crossing(peaks, i, half));
    }
    if (hidden) {
      r.quietSince = null; // not hearing it says nothing now
      return null;
    }
    r.quietSince ??= now.at;
    if (now.at - r.quietSince < SURE_S) return null;
    run = null;
    return r.quietSince - r.last > GUESS_S ? { what: 'lost', at: now.at } : { what: 'off', at: r.stopped };
  }

  return {
    bars,
    get ready() { return known() >= BLOCK; },
    hear(samples, end) {
      // Nothing at all isn't silence. The microphone is still waking up, or the phone took it away.
      if (samples.subarray(0, 32).every((x) => x === 0) || samples.subarray(-32).every((x) => x === 0)) {
        bars.fill(0);
        return null;
      }
      awake ??= end;
      if (end - awake < WAKE_S) return null;
      const now = look(samples, end);
      if (looks.length && now.at - looks.at(-1)!.at > SURE_S) looks = []; // the phone was busy, or the app was away
      looks = [...looks.filter((l) => l.at > now.at - MEMORY_S), now];
      return run ? stops(now, run) : starts(now);
    },
  };
}
