import { calm } from '../app/device';

// The icons do what they stand for: a kettle pours, the lid of the bin lifts, a globe
// turns. Once each time, when the button they are on is pressed, or when the part of
// the page they stand in comes into view. What each of them does is in src/acts.css.

const PRESSED = 'button, a, summary, label';
const FIRST_MS = 220; // the screen comes first
const STEP_MS = 45; // then one shortly after the other, from the top down

// One that moves already goes on, and one with a movement of its own keeps that.
const moves = (icon: Element) => [icon, ...icon.children].some((el) => getComputedStyle(el).animationName !== 'none');

export function act(icon: SVGElement): void {
  if (!icon.isConnected || moves(icon)) return;
  icon.dataset.acts = '';
  void Promise.allSettled(icon.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => delete icon.dataset.acts);
}

export function actWhenPressed(): void {
  document.addEventListener('pointerdown', ({ target }) => {
    if (calm() || !(target instanceof Element)) return;
    target.closest(PRESSED)?.querySelectorAll<SVGElement>('.icon').forEach(act);
  }, { passive: true, capture: true });
}

let watch: IntersectionObserver | undefined;
const watcher = () => (watch ??= new IntersectionObserver((seen) => {
  seen.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
    watch!.unobserve(target);
    setTimeout(() => act(target as SVGElement), FIRST_MS + i * STEP_MS);
  });
}, { threshold: 1, rootMargin: '0px 0px -10% 0px' }));

// The ref of every icon that isn't on a button.
export function whenSeen(icon: SVGSVGElement | null) {
  if (!icon || calm() || icon.closest(PRESSED)) return;
  watcher().observe(icon);
  return () => watcher().unobserve(icon);
}
