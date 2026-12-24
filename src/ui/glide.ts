import { useLayoutEffect, useRef, type RefObject } from 'react';
import { calm } from '../app/device';
import { haunt, leave } from './ghost';

// When a card goes, the ones under it come up to its place, and they make room when it
// comes back. The function this gives is called just before such a change, with the
// card that will go. change: what shows that it has happened.
export function useGlide(box: RefObject<HTMLElement | null>, change: unknown): (gone?: HTMLElement | null) => void {
  const before = useRef<{ tops: Map<Element, number>; copy: HTMLElement | null } | null>(null);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || calm()) return;
    for (const [el, top] of was.tops) {
      const by = el.isConnected ? top - el.getBoundingClientRect().top : 0;
      if (Math.abs(by) > 1) el.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: 380, delay: was.copy ? 80 : 0, fill: 'backwards', easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    }
    if (was.copy) haunt(document.body, was.copy);
  }, [change]);
  return (gone) => {
    before.current = { tops: new Map([...box.current!.children].map((el) => [el, el.getBoundingClientRect().top])), copy: gone ? leave(gone, 'card-away') : null };
  };
}
