import type { ReactNode } from 'react';

export interface Setting { now: string; was: string; words: string }

// What to set for the next shot or brew. The app changes one thing at a time, so
// that one is large, to read while K turns the grinder, and the rest is a line.
// children: the ring, when it is the grind.
export function NextSettings<Name extends string>({ settings, changed, show = changed, children }: { settings: Partial<Record<Name, Setting>>; changed: Name | null; show?: Name | null; children?: ReactNode }) {
  const rest = (Object.keys(settings) as Name[]).filter((name) => name !== show).map((name) => settings[name]!.words);
  return (
    <>
      {show && settings[show] && (
        <p className="one-change">
          <span className="grind-value figure">{settings[show].now}</span>
          {show === changed && <span className="hint">was {settings[show].was}</span>}
        </p>
      )}
      {children}
      <p>{changed ? 'Keep the rest: ' : show ? 'With ' : 'The same again: '}{rest.join(', ')}.</p>
    </>
  );
}
