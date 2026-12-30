// Light or dark. K chooses in Settings, and until then the app is light, also on a phone
// in dark mode. The styles ask <html data-look="dark">, never the phone. The same rule is
// in index.html once more, because it has to be decided before the first paint.
import { useSyncExternalStore } from 'react';
import { readStored } from './data';
import { calm } from './device';

export type Look = 'light' | 'dark' | 'phone';
export const LOOKS: { value: Look; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'phone', label: 'Same as phone' },
];

export const isDark = (chosen: unknown, phoneIsDark: boolean): boolean => chosen === 'dark' || (chosen === 'phone' && phoneIsDark);

const page = () => document.documentElement;
const phone = () => window.matchMedia('(prefers-color-scheme: dark)');
const tellPhone = (name: string, content: string) => { document.querySelector<HTMLMetaElement>(`meta[name=${name}]`)!.content = content; };
const told = new Set<() => void>();

export function showLook(chosen: unknown = readStored('look')): void {
  const dark = isDark(chosen, phone().matches);
  if (dark) page().dataset.look = 'dark';
  else delete page().dataset.look;
  tellPhone('color-scheme', dark ? 'dark' : 'light');
  tellPhone('theme-color', getComputedStyle(page()).getPropertyValue('--bg').trim()); // behind the phone's clock
  told.forEach((tell) => tell());
}

// K picks another look: it opens in a circle from what K tapped. With Reduce Motion the
// one fades into the other.
export function changeLook(look: Look, tapped: Element): void {
  if (!('startViewTransition' in document)) return showLook(look);
  page().classList.add('look-changes');
  const change = document.startViewTransition(() => showLook(look));
  change.finished.finally(() => page().classList.remove('look-changes'));
  if (calm()) return;
  const { left, right, top, bottom } = tapped.getBoundingClientRect();
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  change.ready.then(() => page().animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 520, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }), () => {});
}

// The phone changes by itself in the evening. It counts when K chose "Same as phone".
export const followPhone = () => phone().addEventListener('change', () => showLook());

// For a picture that is made from the colours of the page, such as the poster of a month
export const useDark = (): boolean =>
  useSyncExternalStore((tell) => { told.add(tell); return () => told.delete(tell); }, () => page().dataset.look === 'dark');
