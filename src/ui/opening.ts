import { crumble, middleOf } from './scatter';

// The opening of the app, once each time it starts. The page itself (index.html) draws
// a bean that drops, so there is something to see while the app loads. The first screen
// waits until it has landed, and then they go on together: the bean cracks, and the
// screen comes in behind it. K can tap from then on.
const LATEST_MS = 800; // a screen that waits for longer than this waits for nothing

const bean = document.getElementById('opening');
const landing = [...(bean?.querySelectorAll('.half') ?? [])].flatMap((half) => half.getAnimations());
export const landed: Promise<unknown> | null = landing.length === 0 ? null
  : Promise.race([Promise.allSettled(landing.map((a) => a.finished)), new Promise((done) => setTimeout(done, LATEST_MS))]);

// As soon as there is anything to see, be it a screen or what went wrong.
export function openWhenThere(root: HTMLElement): void {
  if (!bean) return;
  if (!landed) return bean.remove();
  const watch = new MutationObserver(() => {
    watch.disconnect();
    bean.dataset.opens = '';
    crumble(middleOf(bean));
    const parts = [...bean.children].flatMap((el) => el.getAnimations());
    void Promise.allSettled(parts.map((a) => a.finished)).then(() => bean.remove());
  });
  watch.observe(root, { childList: true });
}
