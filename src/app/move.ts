// Which way a new screen comes in, so going deeper and coming back look
// different. App.tsx writes the answer on <html>, and styles.css does the rest.
export type Move = 'forward' | 'back' | 'up' | 'swap' | 'none';

const TABS = ['/', '/bags', '/history', '/settings'];
const depth = (path: string) => (TABS.includes(path) ? 0 : path.split('/').length - 1);

// swiped: back or forward, but not with the app's own Back button. The phone has
// already moved the screen under K's finger, so moving it again would look broken.
export function moveBetween(from: string | null, to: string, swiped: boolean): Move {
  if (from === null || from === to || swiped) return 'none';
  if (to === '/timer' || to === '/brew') return 'up';
  if (depth(from) === 0 && depth(to) === 0) return 'swap';
  return depth(to) < depth(from) ? 'back' : 'forward';
}

let tapped = false;
export const tapBack = () => { tapped = true; };
export function takeBackTap(): boolean {
  const was = tapped;
  tapped = false;
  return was;
}
