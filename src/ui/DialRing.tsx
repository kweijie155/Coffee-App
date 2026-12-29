import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { calm } from '../app/device';
import { buzz, HAS_SWITCH, notchTaps } from '../app/feel';
import { notch, snapGrind } from '../app/grind';
import { seenBefore, type Bead } from '../app/shotMap';
import { defaultRules } from '../engine';
import { FeltSwitch } from './Felt';
import { Icon } from './Icon';
import { spill } from './scatter';
import { MapGround, ShotMap } from './ShotMap';

const { min, max, step_unit, recommended_resolution } = defaultRules.gear.grinder.dial;
const STEP = 26; // how wide one step is in the picture
const HEIGHT = 56;
const SLOP = 6; // a thumb moves this many pixels in a tap
const CARRY_MS = 80; // let go while it moves, and the ring goes on for this much longer
const GLIDE_MS = 300; // the same for the page, when K scrolls it from the ring
const FURTHEST = 1.2; // a longer turn starts from here, so K can follow it
const KICK = [13, -4.5, 1.6, 0]; // degrees: a notch pushes the pointer aside, and it swings back
const KICK_MS = 280;

// Where a setting is on the ring: in the picture, and as a part of its width.
const x = (v: number) => Math.round(((v - min) / step_unit) * STEP * 10) / 10;
const share = (v: number) => `${((v - min) / (max - min)) * 100}%`;

// The whole dial, drawn once. After that only its place changes, so it is as
// smooth as scrolling. Each groove along the bottom is one notch.
const every = (gap: number) => Array.from({ length: Math.round((max - min) / gap) + 1 }, (_, i) => min + i * gap);
const lines = (gap: number, top: number, bottom: number) => every(gap).map((v) => `M${x(v)} ${top}V${bottom}`).join('');
const SCALE = (
  <svg viewBox={`0 0 ${x(max)} ${HEIGHT}`}>
    <path d={lines(step_unit, 0, 10)} />
    <path className="ring-half" d={lines(step_unit * 5, 0, 16)} />
    <path className="ring-grip" d={lines(recommended_resolution, 46, HEIGHT)} />
    {every(step_unit * 5).map((v) => <text key={v} x={x(v)} y="36">{v.toFixed(1)}</text>)}
  </svg>
);

// The setting the ring last stood at, on any screen. The next ring starts from
// there, so it turns the way K has to turn the grinder, and only once.
let stoodAt: number | null = null;

// The shots on the map that was drawn last. Only the ones after them are drawn in front of K.
let drawn: string[] = [];

interface Hold { id: number; x: number; y: number; onRing: boolean; at: number; before: number; notch: number; sliding: boolean; scrolls: number | null; path: { t: number; x: number; y: number }[]; taps: ReturnType<typeof notchTaps> }

// The ring of the grinder. The pointer stays still and the ring turns behind it,
// as on the real one. earlier: the settings before this one, each a small circle,
// with a line to the pointer. recipe: an empty pointer, when K has set something
// else. beads: what K tried with this bag, for the map over the ring.
// With onChange it can be turned: it follows the thumb exactly, a flick carries
// it a bit further, and it always comes to rest in a notch. Each notch gives the
// thumb a small tap, on phones that can. The number is right at once; only the
// ring takes a moment. K can catch it while it still turns.
export function DialRing({ value, earlier = [], recipe, beads = [], limits = [min, max], onChange }: { value: number; earlier?: number[]; recipe?: number; beads?: Bead[]; limits?: [number, number]; onChange?: (v: number) => void }) {
  const ring = useRef<HTMLDivElement>(null);
  const turning = useRef<HTMLDivElement>(null);
  const pointer = useRef<SVGSVGElement>(null);
  const felt = useRef<HTMLInputElement>(null);
  const hold = useRef<Hold | null>(null);
  const looking = useRef(0);
  const own = recipe !== undefined && recipe !== value;
  const been = [...new Set(earlier)].filter((v) => v !== value && !(own && v === recipe));
  const ends = [Math.min(value, ...been), Math.max(value, ...been)];
  const mapped = beads.map((b) => b.id).join();
  const [seen] = useState(() => seenBefore(drawn, beads.map((b) => b.id)));
  useEffect(() => { drawn = beads.map((b) => b.id); }, [mapped]);

  const place = (v: number) => { turning.current!.style.transform = `translateX(-${share(v)})`; };
  const smooth = (on: boolean) => { turning.current!.style.transition = on ? '' : 'none'; };
  const perPixel = () => (max - min) / turning.current!.getBoundingClientRect().width;
  const within = (v: number) => Math.min(limits[1], Math.max(limits[0], v));
  // Where the ring is right now, also half way through a turn.
  const standsAt = () => min - new DOMMatrix(getComputedStyle(turning.current!).transform).m41 * perPixel();

  // One notch goes by under the pointer. way: 1 when the ring goes to the left.
  function pass(v: number, way: number, byHand: boolean) {
    if (calm()) return;
    pointer.current!.animate({ rotate: KICK.map((deg) => `${deg * way}deg`) }, { duration: KICK_MS, easing: 'ease-in-out' });
    if (!byHand) return;
    const { left, width, bottom } = ring.current!.getBoundingClientRect();
    spill({ x: left + width / 2, y: bottom - 3 }, v, [min, max], way);
  }
  // The ring turns by itself: when it arrives, and after K let go.
  function lookOn(from: number, byHand: boolean) {
    cancelAnimationFrame(looking.current);
    if (calm()) return;
    let last = Math.round(from / recommended_resolution);
    const look = () => {
      if (!turning.current) return;
      const v = standsAt();
      const now = Math.round(v / recommended_resolution);
      if (now !== last) pass(v, Math.sign(now - last), byHand);
      last = now;
      if (turning.current.getAnimations().length > 0) looking.current = requestAnimationFrame(look);
    };
    looking.current = requestAnimationFrame(look);
  }
  useEffect(() => () => cancelAnimationFrame(looking.current), []);

  useLayoutEffect(() => {
    if (hold.current?.sliding) return; // the thumb has it
    const from = stoodAt ?? earlier.at(-1) ?? value;
    const arrives = !turning.current!.style.transform;
    const start = Math.max(value - FURTHEST, Math.min(value + FURTHEST, from));
    if (arrives || Math.abs(from - value) > FURTHEST) {
      smooth(false);
      place(start);
      perPixel(); // reading a size makes the browser start from here
    }
    smooth(true);
    if (arrives) turning.current!.style.transition = 'var(--arrive)'; // once the page is there
    place(value);
    if (stoodAt !== value) lookOn(start, false);
    stoodAt = value;
  }, [value]);

  function down(e: PointerEvent) {
    if (!onChange || !e.isPrimary || e.button !== 0) return;
    const at = standsAt(); // it stops there
    cancelAnimationFrame(looking.current);
    const onRing = e.clientY >= turning.current!.getBoundingClientRect().top; // and not on the map over it
    hold.current = { id: e.pointerId, x: e.clientX, y: e.clientY, onRing, at, before: value, notch: value, sliding: false, scrolls: null, path: [], taps: notchTaps(felt.current) };
    hold.current.taps.land(e.clientX);
    smooth(false);
    place(at);
    if (onRing) ring.current!.dataset.press = side(e) < 0 ? 'finer' : 'coarser';
  }
  function move(e: PointerEvent) {
    const h = hold.current;
    if (!h || h.id !== e.pointerId) return;
    if (e.buttons === 0) return cancel(); // let go outside the ring
    h.path.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    const moved = e.clientX - h.x;
    const up = Math.abs(e.clientY - h.y);
    // Up or down is for the page. Android scrolls it and takes the touch away. An
    // iPhone can't scroll from its own switch, so there the page is moved here.
    if (!h.sliding && h.scrolls === null && up > SLOP * 2 && up > Math.abs(moved)) {
      h.scrolls = page().scrollTop;
      delete ring.current!.dataset.press;
    }
    if (h.scrolls !== null) {
      if (HAS_SWITCH && h.onRing) page().scrollTop = h.scrolls + h.y - e.clientY;
      return h.taps.follow(e.clientX);
    }
    if (!h.sliding) {
      if (Math.abs(moved) < SLOP || Math.abs(moved) < up) return;
      h.sliding = true;
      h.x += Math.sign(moved) * SLOP; // starts from here, without a jump
      ring.current!.setPointerCapture(e.pointerId);
      ring.current!.dataset.press = 'slide';
    }
    const at = h.at - (e.clientX - h.x) * perPixel();
    place(within(at) + (at - within(at)) / 5); // past the end it gives way a little
    const to = snapGrind(at, limits);
    if (to === h.notch) return h.taps.follow(e.clientX);
    const way = Math.sign(to - h.notch);
    h.notch = to;
    h.taps.tap(e.clientX);
    set(to);
    pass(to, way, true);
  }
  function up(e: PointerEvent) {
    const h = hold.current;
    if (!h || h.id !== e.pointerId) return;
    const recent = h.path.find((p) => e.timeStamp - p.t < CARRY_MS);
    const speed = (along: 'x' | 'y') => (recent && !calm() ? ((along === 'x' ? e.clientX : e.clientY) - recent[along]) / Math.max(1, e.timeStamp - recent.t) : 0);
    if (h.scrolls !== null) {
      if (HAS_SWITCH && h.onRing && speed('y') !== 0) page().scrollBy({ top: -speed('y') * GLIDE_MS, behavior: 'smooth' });
      return cancel();
    }
    if (!h.sliding && !h.onRing) return cancel(); // a tap on the map changes nothing
    let to = notch(value, side(e), limits);
    if (!h.sliding) {
      if (!HAS_SWITCH) buzz();
    } else {
      to = snapGrind(h.at - (e.clientX - h.x + speed('x') * CARRY_MS) * perPixel(), limits);
    }
    rest(to);
  }
  // The phone took the touch over, for example to scroll: nothing changes.
  function cancel() {
    if (hold.current) rest(hold.current.sliding ? hold.current.before : value);
  }
  function rest(v: number) {
    hold.current!.taps.lift();
    hold.current = null;
    delete ring.current!.dataset.press;
    smooth(true);
    const from = standsAt();
    place(v);
    set(v);
    stoodAt = v;
    lookOn(from, true);
  }
  const page = () => ring.current!.closest('#root')!;
  const side = (e: PointerEvent) => { const r = ring.current!.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? -1 : 1; };
  const set = (v: number) => { if (v !== value) onChange!(v); };

  return (
    <div ref={ring} className={['ring', onChange && 'ring-turns', mapped && 'mapped'].filter(Boolean).join(' ')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      {mapped && <MapGround />}
      <div ref={turning} className="ring-scale" style={{ aspectRatio: `${x(max)} / ${HEIGHT}` }} aria-hidden="true">
        {SCALE}
        {mapped && <svg className="ring-map" viewBox={`0 0 ${x(max)} ${HEIGHT}`}><ShotMap beads={beads} next={recipe ?? value} at={x} seen={seen} /></svg>}
        {been.length > 0 && <i className="ring-way" style={{ left: share(ends[0]), width: share(min + ends[1] - ends[0]) }} />}
        {been.map((v) => <i key={v} className="ring-was" style={{ left: share(v) }} />)}
        {own && <svg className="ring-recipe" viewBox="0 0 20 18" style={{ left: share(recipe) }}><path d="M10 16 2 1h16z" /></svg>}
      </div>
      <svg ref={pointer} className="ring-now" viewBox="0 0 20 28" aria-hidden="true"><path d="M1 0h18l-7.5 13v15h-3v-15z" /></svg>
      {onChange && (
        <>
          <span className="ring-end" aria-hidden="true"><Icon name="back" />finer</span>
          <span className="ring-end" aria-hidden="true">coarser<Icon name="next" /></span>
          <input
            type="range" aria-label="Grinder dial" aria-valuetext={value.toFixed(2)}
            min={limits[0]} max={limits[1]} step={recommended_resolution}
            value={value} onChange={(e) => set(snapGrind(Number(e.target.value), limits))}
          />
          <FeltSwitch ref={felt} />
        </>
      )}
    </div>
  );
}
