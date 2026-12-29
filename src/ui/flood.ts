import { haunt, leave } from './ghost';

// The timer changes its colours. The new ones are there at once, under a copy of the
// screen as it was, and a hole in that copy grows out from the time. So the time is
// never covered, and everything else is read in the old colours or in the new ones, and
// never in half of each.
export function flood(screen: HTMLElement, from: { x: number; y: number }): void {
  const was = leave(screen, 'flood');
  if (!was) return;
  was.style.setProperty('--from-x', `${from.x}px`);
  was.style.setProperty('--from-y', `${from.y}px`);
  haunt(document.body, was);
}
