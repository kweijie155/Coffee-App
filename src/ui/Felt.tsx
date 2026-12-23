import { useRef, type ButtonHTMLAttributes, type Ref } from 'react';
import { buzz, HAS_SWITCH } from '../app/feel';

// An iPhone's own switch, which gives a small tap when a finger flips it. It is
// never seen, and VoiceOver and a keyboard skip it. See src/app/feel.ts.
export const FeltSwitch = ({ ref }: { ref?: Ref<HTMLInputElement> }) => HAS_SWITCH && (
  <input ref={ref} type="checkbox" {...{ switch: '' }} className="felt-switch" tabIndex={-1} aria-hidden="true" />
);

// A button K can feel, for when their eyes are on the machine. On an iPhone a
// see-through label lies over it: the tap flips the switch inside the label, and
// the label passes the tap on to the button.
export function FeltButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const button = useRef<HTMLButtonElement>(null);
  if (!HAS_SWITCH) return <button type="button" {...props} onClick={(e) => { buzz(); props.onClick?.(e); }} />;
  return (
    <span className="felt">
      <button type="button" {...props} ref={button} />
      <label aria-hidden="true" onClick={(e) => { if (e.target === e.currentTarget) button.current!.click(); }}><FeltSwitch /></label>
    </span>
  );
}
