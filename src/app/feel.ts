// What K feels under a finger.
//
// An Android phone vibrates when a page asks for it. An iPhone doesn't: the only
// tap a web page can give there is the one its own switch gives while a real
// finger flips it. (A script that clicks the switch gets nothing since iOS 26.5.)
// While a finger stays down, iOS flips a switch each time the finger crosses its
// middle. So a see-through switch lies over the ring, and at every notch it jumps
// to the other side of the finger: the next bit of movement crosses the middle,
// and K feels one tap. If Apple changes this, the taps stop and nothing else does.
import { TAP_MS } from '../config';

export const HAS_SWITCH = typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype;

// For a phone that can vibrate. Does nothing on an iPhone.
export const buzz = () => void navigator.vibrate?.(TAP_MS);

// One finger on the ring. el: the see-through switch, on an iPhone.
export function notchTaps(el: HTMLInputElement | null) {
  let half: 'left' | 'right' = 'left';
  // Keeps the finger a quarter from one end of the switch, far from its middle.
  const follow = (finger: number) => {
    if (!el) return;
    const { left, width } = el.parentElement!.getBoundingClientRect();
    el.style.transform = `translateX(${finger - left - width * (half === 'left' ? 0.25 : 0.75)}px)`;
    el.getBoundingClientRect(); // iOS looks right after this, so it has to be in place by then
  };
  return {
    follow,
    land(finger: number) {
      if (el) el.checked = false; // off, so its left half is where the finger starts
      follow(finger);
    },
    tap(finger: number) {
      half = half === 'left' ? 'right' : 'left';
      follow(finger);
      if (!el) buzz();
    },
    lift() {
      if (el) el.style.transform = ''; // over the whole ring again
    },
  };
}
