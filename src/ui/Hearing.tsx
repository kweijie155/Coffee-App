import type { Ref } from 'react';
import { Icon } from './Icon';

const BARS = Array.from({ length: 15 }, (_, i) => i);

// On the shot timer: lets the pump start and stop it, and shows what the phone hears. One
// bar for each of the pump's overtones, so they all stand up when it runs. bars: usePump
// moves them, 20 times a second and without React.
export function Hearing({ on, bars, onChange }: { on: boolean; bars: Ref<HTMLSpanElement>; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="hearing" aria-pressed={on} onClick={() => onChange(!on)}>
      <Icon name="ear" />
      <span className={on ? 'visually-hidden' : undefined}>Listen for the pump</span>
      {on && <span ref={bars} className="hearing-bars" aria-hidden="true">{BARS.map((i) => <i key={i} />)}</span>}
    </button>
  );
}
export const showBars = (box: HTMLSpanElement | null, bars: number[]) => bars.forEach((h, i) => (box?.children[i] as HTMLElement | undefined)?.style.setProperty('--h', h.toFixed(2)));
