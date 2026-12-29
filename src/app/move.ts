// Which way a new screen comes in, so going deeper and coming back look
// different. ScreenChange.tsx writes the answer on <html>, and motion.css does
// the rest.
export type Move = 'forward' | 'back' | 'up' | 'down' | 'left' | 'right' | 'later' | 'earlier' | 'none';

const TABS = ['/', '/bags', '/history', '/settings'];
const TIMERS = ['/timer', '/brew'];
const depth = (path: string) => (TABS.includes(path) ? 0 : path.split('/').length - 1);

// swiped: back or forward, but not with the app's own Back button. The phone has
// already moved the screen under K's finger, so moving it again would look broken.
// tapped: with that button. From a coffee K can come back to a shot, and the other way round.
export function moveBetween(from: string | null, to: string, swiped: boolean, tapped = false): Move {
  if (from === null || from === to || swiped) return 'none';
  if (TIMERS.includes(to)) return 'up';
  if (TIMERS.includes(from)) return 'down';
  if (from.startsWith('/history/') && to.startsWith('/history/')) return to < from ? 'earlier' : 'later'; // the page of a calendar is turned
  if (TABS.includes(from) && TABS.includes(to)) return TABS.indexOf(to) < TABS.indexOf(from) ? 'left' : 'right';
  return tapped || depth(to) < depth(from) ? 'back' : 'forward';
}

// Which of the pictures on the screen before is of the same thing as this one, or
// -1. A picture has one or more names, the most exact one first: "log:s1 bag:b1".
export function cameFrom(names: string, before: string[]): number {
  for (const name of names.split(' ')) {
    const at = before.findIndex((other) => other.split(' ').includes(name));
    if (at >= 0) return at;
  }
  return -1;
}

let tapped = false;
export const tapBack = () => { tapped = true; };
export const isBackTap = () => tapped; // for the new screen, while it is drawn for the first time
export function takeBackTap(): boolean {
  const was = tapped;
  tapped = false;
  return was;
}

// Is this a screen that K has just been on? Then it is as they left it, and nothing on it
// is drawn all over again. Right from the moment the screen changes, so ask in an effect or
// a ref, not while drawing.
let back = false;
export const setCameBack = (is: boolean) => { back = is; };
export const cameBack = () => back;
