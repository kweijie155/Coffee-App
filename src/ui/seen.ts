import { useEffect, useState, type RefObject } from 'react';
import { calm } from '../app/device';
import { cameBack } from '../app/move';

const MARGIN = '0px 0px -12%'; // a bit further up than the lower edge

// Whether something has come into view, so that what is drawn there starts when K
// can see it. It stays true.
export function useSeen(ref: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      setSeen(true);
      watch.disconnect();
    }, { rootMargin: MARGIN });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, [ref]);
  return seen;
}

// The same for what moves by CSS alone, as a ref: its movements wait before their first
// moment until K can see it ([data-show] in src/motion.css).
let watch: IntersectionObserver | undefined;
export function onSight(el: HTMLElement | SVGElement | null) {
  if (!el || calm() || cameBack()) return;
  watch ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      (target as HTMLElement).dataset.show = 'now';
      watch!.unobserve(target);
    }
  }, { rootMargin: MARGIN });
  el.dataset.show = 'waits';
  watch.observe(el);
  return () => watch!.unobserve(el);
}
