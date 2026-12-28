import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { calm } from '../app/device';
import { haunt, leave } from './ghost';
import { Icon } from './Icon';

const FAR = 0.35; // let go below this part of its height, and it closes
const FAST = 0.4; // pixels a millisecond: a flick closes it too
const RECENT_MS = 80; // how fast is measured over the last part of the swipe
const CLOSE_MS = [120, 240]; // the faster the flick, the sooner it is gone
const GLIDE = { duration: 340, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', composite: 'add' } as const;
const MOST_UP = 300; // pixels. There is no more panel than this below the screen (its shadow).

// A panel over the screen. The browser's own dialog keeps focus inside it and
// closes it with Escape. It comes up from below, follows a swipe down, and can be
// caught while it moves. When there is more or less in it than before, it glides to
// its new height.
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const sheet = ref.current!;
    if (!open) return sheet.close();
    if (sheet.open) return;
    if (!calm()) sheet.style.translate = '0 100%';
    sheet.showModal();
    sheet.getBoundingClientRect(); // reading a size makes the browser start from here
    sheet.style.translate = '';
  }, [open]);

  // K sees a copy of it go down. The real one is closed at once, so the screen
  // under it works again.
  function close(speed = 0) {
    const sheet = ref.current!;
    const box = sheet.getBoundingClientRect();
    const shade = document.createElement('i');
    shade.style.opacity = getComputedStyle(sheet, '::backdrop').opacity;
    const copy = leave(sheet, 'sheet-away', box, shade);
    if (copy) {
      const [soon, late] = CLOSE_MS;
      const ms = speed > 0 ? (innerHeight - box.top) / speed : late;
      copy.style.setProperty('--ms', `${Math.min(late, Math.max(soon, ms))}ms`);
      haunt(document.body, copy);
      copy.lastElementChild!.scrollTop = sheet.scrollTop;
    }
    onClose();
  }
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });

  const gliding = useRef<Animation | null>(null);
  useEffect(() => {
    const sheet = ref.current!;
    let was = 0; // closed
    const watch = new ResizeObserver(() => {
      const now = sheet.offsetHeight;
      const by = was > 0 && now > 0 ? Math.max(-MOST_UP, now - was) : 0;
      was = now;
      // A fold that opens or closes takes the panel along by itself.
      if (Math.abs(by) > 1 && !calm() && !sheet.querySelector('[data-moving]')) gliding.current = sheet.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], GLIDE);
    });
    watch.observe(sheet);
    return () => watch.disconnect();
  }, []);

  // Touch events and not pointer events: only they can keep the phone from
  // scrolling the panel when a swipe down starts at its top.
  useEffect(() => {
    const sheet = ref.current!;
    let hold: { x: number; y: number; at: number; drags: boolean | null; path: { t: number; y: number }[] } | null = null;
    const catchIt = (at: number) => {
      sheet.style.transition = 'none';
      place(at);
    };
    const place = (y: number) => {
      sheet.style.translate = `0 ${y < 0 ? y / 5 : y}px`; // upwards it gives way a little
      sheet.style.setProperty('--shade', String(1 - Math.max(0, y) / sheet.offsetHeight));
    };
    const start = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0];
      const at = sheet.getBoundingClientRect().top - sheet.offsetTop; // how far from where it rests
      hold = e.touches.length > 1 ? null : { x, y, at, drags: at > 1 || null, path: [] };
      if (!hold?.drags) return;
      gliding.current?.cancel(); // it was still moving
      catchIt(at);
    };
    const move = (e: TouchEvent) => {
      if (!hold || e.touches.length > 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      // Down from the top is for the panel. Anything else scrolls what is in it.
      hold.drags ??= y > hold.y && y - hold.y > Math.abs(x - hold.x) && sheet.scrollTop <= 0;
      if (!hold.drags) return;
      e.preventDefault();
      hold.path.push({ t: e.timeStamp, y });
      catchIt(hold.at + y - hold.y);
    };
    const end = (e: TouchEvent) => {
      const h = hold;
      hold = null;
      if (!h?.drags) return;
      const last = h.path.at(-1);
      const from = last && h.path.find((p) => last.t - p.t < RECENT_MS);
      const held = last && e.timeStamp - last.t > RECENT_MS; // the finger stopped before it let go
      const speed = from && last.t > from.t && !held ? (last.y - from.y) / (last.t - from.t) : 0;
      const far = last && h.at + last.y - h.y > sheet.offsetHeight * FAR && speed >= 0;
      if (e.type === 'touchend' && (far || speed > FAST)) latest.current(speed);
      sheet.style.transition = '';
      sheet.style.translate = '';
      sheet.style.removeProperty('--shade');
    };
    sheet.addEventListener('touchstart', start, { passive: true });
    sheet.addEventListener('touchmove', move, { passive: false });
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
    return () => {
      sheet.removeEventListener('touchstart', start);
      sheet.removeEventListener('touchmove', move);
      sheet.removeEventListener('touchend', end);
      sheet.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <dialog
      ref={ref} className="sheet" aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClose={() => { if (open) onClose(); }}
      onClick={(e) => { if (e.target === ref.current) close(); }}
    >
      {open && (
        <div className="sheet-body">
          <header>
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-button" aria-label="Close" onClick={() => close()}><Icon name="close" /></button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
