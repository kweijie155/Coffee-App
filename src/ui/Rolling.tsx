import { useEffect, useState, type CSSProperties } from 'react';
import { calm } from '../app/device';
import { rolled } from '../app/digits';

// What each number was when K saw it last, by its name, on any screen.
const seen = new Map<string, string>();

// A number that rolls on to its new value like a counter: only the digits that changed,
// the way it went. The number itself is right from the start. What rolls is a copy that
// lies over it for a moment (src/motion.css), so VoiceOver reads one number.
// of: its name. On a screen that is opened again it starts from what K saw there last,
// or else from this one: from. still: K is turning it, so it is just right at once.
export function Rolling({ value, of, from, still = false }: { value: string; of?: string; from?: string; still?: boolean }) {
  const [{ was, now, late }, set] = useState(() => ({ was: (!calm() && ((of && seen.get(of)) || from)) || value, now: value, late: true }));
  if (now !== value) set({ was: still || calm() ? value : now, now: value, late: false });
  useEffect(() => { if (of) seen.set(of, value); }, [of, value]);
  const roll = rolled(was, now);
  if (!roll) return <span className="rolling"><span>{value}</span></span>;
  const { cells, way, last } = roll;
  return (
    <span className={late ? 'rolling late' : 'rolling'} style={{ '--way': way, '--last': last } as CSSProperties}>
      <span className="rolls">{value}</span>
      <span
        key={`${was} ${now}`} className="rolling-copy" aria-hidden="true"
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) set({ was: value, now: value, late: false }); }}
      >
        {cells.map((c, i) => (c.nth === null ? c.now : (
          <span key={i} className={cells.length > 1 ? 'wheel' : 'wheel whole'} style={{ '--nth': c.nth } as CSSProperties}><i>{c.was}</i><i>{c.now}</i></span>
        )))}
      </span>
    </span>
  );
}
