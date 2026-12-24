import { calm } from '../app/device';

const OPEN_MS = 220;
const CLOSE_MS = 180;

// Every fold (a details with its summary) opens and closes smoothly, so what is
// below it doesn't jump. Tapped again on the way, it turns round where it is.
export function smoothFolds(): void {
  const closing = new WeakMap<Element, Animation>();
  document.addEventListener('click', (e) => {
    const fold = e.target instanceof Element && e.target.closest('summary')?.parentElement;
    if (!(fold instanceof HTMLDetailsElement) || e.defaultPrevented || calm()) return;
    e.preventDefault();
    const from = fold.offsetHeight;
    const opens = !fold.open || closing.has(fold);
    for (const a of fold.getAnimations()) a.cancel();
    fold.open = opens;
    const to = fold.offsetHeight;
    fold.open = true; // its words stay until it is closed
    fold.toggleAttribute('data-closing', !opens);
    fold.toggleAttribute('data-moving', true);
    const style = getComputedStyle(fold);
    const moving = fold.animate({ height: [`${from}px`, `${to}px`] }, { duration: opens ? OPEN_MS : CLOSE_MS, easing: style.getPropertyValue('--glide') });
    if (opens) closing.delete(fold);
    else closing.set(fold, moving);
    moving.onfinish = () => {
      closing.delete(fold);
      fold.open = opens;
      fold.removeAttribute('data-closing');
      fold.removeAttribute('data-moving');
    };
  });
}
