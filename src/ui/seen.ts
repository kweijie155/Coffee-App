import { useEffect, useState, type RefObject } from 'react';

// Whether something has come into view, so that what is drawn there starts when K
// can see it. It stays true.
export function useSeen(ref: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      setSeen(true);
      watch.disconnect();
    }, { rootMargin: '0px 0px -12%' });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, [ref]);
  return seen;
}
