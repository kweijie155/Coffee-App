import { useRef, useState, type PointerEvent } from 'react';
import { grindChange, notch, snapGrind } from '../app/grind';
import { defaultRules } from '../engine';
import { DIAL_ACROSS, DialStrip } from './DialStrip';
import { Icon } from './Icon';

const SLOP = 6; // a thumb moves this many pixels in a tap

// The grind number and the grinder's dial. K slides it left or right anywhere on
// the row and the dial follows, or taps one end for a small notch. The hidden
// slider is the same control for VoiceOver and a keyboard. The line under the
// dial changes its words but never its size, so the row stays under the thumb.
export function GrindDial({ value, recipe, previous, limits, onChange }: { value: number; recipe: number; previous?: number; limits: [number, number]; onChange: (v: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number; from: number; sliding: boolean } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [byHand, setByHand] = useState(false);
  const change = grindChange(recipe, value);
  const finest = value === limits[0] && value > defaultRules.gear.grinder.dial.min;

  const set = (v: number) => {
    setByHand(true);
    if (v !== value) onChange(v);
  };
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    start.current = { id: e.pointerId, x: e.clientX, from: value, sliding: false };
  }
  function move(e: PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (e.buttons === 0) { start.current = null; return; } // let go outside the row
    const moved = e.clientX - s.x;
    if (!s.sliding) {
      if (Math.abs(moved) < SLOP) return;
      s.sliding = true;
      s.x += Math.sign(moved) * SLOP; // starts from here, without a jump
      row.current!.setPointerCapture(e.pointerId);
    }
    // Sliding to the left brings the higher numbers in, as on a paper strip.
    const perPixel = DIAL_ACROSS / row.current!.querySelector('.dial')!.getBoundingClientRect().width;
    const at = Math.min(limits[1], Math.max(limits[0], s.from - (e.clientX - s.x) * perPixel));
    setHeld(at);
    set(snapGrind(at, limits));
  }
  function up(e: PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setHeld(null);
    if (s.sliding || (e.target as Element).closest('button')) return;
    const dial = row.current!.querySelector('.dial')!.getBoundingClientRect();
    if (e.clientX >= dial.left) set(notch(value, e.clientX < dial.left + dial.width / 2 ? -1 : 1, limits));
  }
  // The phone took the gesture over, for example to scroll: nothing changes.
  function cancel() {
    const s = start.current;
    start.current = null;
    setHeld(null);
    if (s?.sliding) onChange(s.from);
  }

  return (
    <div ref={row} className="grind" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      <span className="grind-value figure">{value.toFixed(2)}</span>
      <div className="grind-dial">
        <DialStrip value={value} previous={previous} recipe={recipe} held={held} byHand={byHand} />
        <p className="grind-hint">
          <Icon name="back" />
          {change && held === null
            ? <button type="button" onClick={() => set(recipe)}>Back to {recipe.toFixed(2)}</button>
            : <span>{finest ? 'As fine as is safe' : held === null ? 'Slide to change' : change ?? 'Same as the recipe'}</span>}
          <Icon name="next" />
        </p>
      </div>
      <input
        type="range" aria-label="Grinder dial" aria-valuetext={`${value.toFixed(2)}${change ? `, ${change} than the recipe` : ''}`}
        min={limits[0]} max={limits[1]} step={defaultRules.gear.grinder.dial.recommended_resolution}
        value={value} onChange={(e) => set(snapGrind(Number(e.target.value), limits))}
      />
    </div>
  );
}
