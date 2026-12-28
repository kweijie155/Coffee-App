import { useLayoutEffect, useRef } from 'react';
import { calm } from '../app/device';
import { scrollArea } from '../app/scroll';
import { haunt, leave } from './ghost';

const GLIDE = { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'backwards' } as const;
const COME = { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' } as const;

type Place = Pick<DOMRect, 'top' | 'bottom'>;
const seen = ({ top, bottom }: Place, screen: number) => bottom > 0 && top < screen;

// How far a part of the screen glides, or that it is new there. Only what K sees moves,
// and what was further away than a screen doesn't race through the others.
export function wayOf(then: Place | undefined, now: Place, screen: number): number | 'new' {
  const by = then ? then.top - now.top : Infinity;
  if (Math.abs(by) < screen) return seen(then!, screen) || seen(now, screen) ? by : 0;
  return seen(now, screen) ? 'new' : 0;
}

// When something comes, goes or changes places, what is around it glides to its new
// place. The function this gives is called just before such a change. which: the parts
// that move. change: what shows that it has happened. away: how a part goes (motion.css).
// still: what K has just tapped. It stays under the finger, whatever comes or goes above.
export function useGlide(which: string, change: unknown, away = 'thins-out'): (still?: Element) => void {
  const before = useRef<{ places: Map<HTMLElement, DOMRect>; still?: Element; top: number } | null>(null);
  const going = useRef<Animation[]>([]);
  const parts = () => [...scrollArea().querySelectorAll<HTMLElement>(which)];
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was) return;
    for (const a of going.current) a.cancel(); // a tap in the middle of the last change
    going.current = [];
    if (was.still?.isConnected) scrollArea().scrollTop += was.still.getBoundingClientRect().top - was.top;
    if (calm()) return;
    const gone = [...was.places].filter(([el, place]) => !el.isConnected && seen(place, innerHeight));
    // First what goes, then the rest.
    const [delay, late] = gone.length > 0 ? [60, 100] : [0, 30];
    const moved = new Map<Element, number>();
    for (const el of parts()) {
      if (was.still && el.contains(was.still)) continue;
      const way = wayOf(was.places.get(el), el.getBoundingClientRect(), innerHeight);
      const along = [...moved].find(([around]) => around.contains(el))?.[1] ?? 0;
      if (way === 'new') {
        // Some have their own way of coming in.
        if (el.getAnimations().length === 0) going.current.push(el.animate([{ opacity: 0, translate: '0 14px' }, {}], { ...COME, delay: late }));
      } else if (Math.abs(way - along) > 1) going.current.push(el.animate([{ translate: `0 ${way - along}px` }, { translate: '0 0' }], { ...GLIDE, delay }));
      if (way !== 'new') moved.set(el, way);
    }
    for (const [el, place] of gone) {
      const copy = leave(el, away, place);
      if (copy) haunt(document.body, copy);
    }
  }, [change]);
  return (still) => {
    before.current = { places: new Map(parts().map((el) => [el, el.getBoundingClientRect()])), still, top: still?.getBoundingClientRect().top ?? 0 };
  };
}
