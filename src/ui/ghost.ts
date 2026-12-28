import { useLayoutEffect, type RefObject } from 'react';
import { calm } from '../app/device';

// What goes away is shown by a copy: the real thing is gone at once, so K never has
// to wait for it. A copy can't be tapped, VoiceOver doesn't see it, and it is
// removed once its movement (src/motion.css) is over, or was cut short.
export function ghost(kind: string, ...parts: Node[]): HTMLElement {
  const box = document.createElement('div');
  box.className = `ghost ${kind}`;
  box.inert = true;
  box.setAttribute('aria-hidden', 'true');
  box.append(...parts);
  return box;
}

export function haunt(where: Element, copy: HTMLElement, gone: () => void = () => copy.remove()): void {
  where.append(copy);
  // Asked in the next frame, when the browser lays everything out anyway. Asked at
  // once, it would do that again for each copy, and K would wait for it.
  requestAnimationFrame(() => void Promise.allSettled(copy.getAnimations({ subtree: true }).map((a) => a.finished)).then(gone));
}

// The element as it is now, in the same place on the screen. place: where it was, when
// it is gone already.
export function leave(el: HTMLElement, kind: string, place = el.getBoundingClientRect(), ...parts: Node[]): HTMLElement | null {
  if (calm()) return null;
  const { top, left, width, height } = place;
  const twin = el.cloneNode(true) as HTMLElement;
  // A picked answer in the copy would take the pick away from the real ones.
  for (const answer of twin.querySelectorAll('input[type=radio]')) answer.removeAttribute('name');
  Object.assign(twin.style, { position: 'absolute', inset: 'auto', top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px`, margin: '0', translate: 'none' });
  return ghost(kind, ...parts, twin);
}

// Shows this element leaving when it is taken off its screen. Not when the whole
// screen goes, which has its own way out.
export function useGhost(ref: RefObject<HTMLElement | null>, kind: string): void {
  useLayoutEffect(() => {
    const el = ref.current!;
    const around = el.parentElement!;
    return () => {
      const copy = leave(el, kind);
      queueMicrotask(() => { if (copy && !el.isConnected && around.isConnected) haunt(document.body, copy); });
    };
  }, []);
}
