import type { ReactNode } from 'react';
import { ChangePicture, type Changes } from './ChangePicture';
import { Rolling } from './Rolling';

type Name = Changes | 'grind';
// more: the new one is higher, for the picture beside it. The grind has the ring.
export interface Setting { now: string; was: string; words: string; more?: boolean }

const SHORT = 8; // characters. Words like "Standard flush" are drawn smaller, so they fit on a line

// What to set for the next shot or brew. The app changes one thing at a time, so
// that one is large, to read while K turns the grinder, and the rest is a line.
// children: the ring, when it is the grind.
export function NextSettings({ settings, changed, show = changed, children }: { settings: Partial<Record<Name, Setting>>; changed: Name | null; show?: Name | null; children?: ReactNode }) {
  const rest = (Object.keys(settings) as Name[]).filter((name) => name !== show).map((name) => settings[name]!.words);
  return (
    <>
      {show && settings[show] && (
        <p className="one-change">
          {show !== 'grind' && show === changed && <ChangePicture what={show} more={settings[show].more ?? true} />}
          <span className={settings[show].now.length > SHORT ? 'grind-value long figure' : 'grind-value figure'}><Rolling value={settings[show].now} from={show === changed ? settings[show].was : undefined} /></span>
          {show === changed && <span className="hint">was {settings[show].was}</span>}
        </p>
      )}
      {children}
      <p>{changed ? 'Keep the rest: ' : show ? 'With ' : 'The same again: '}{rest.join(', ')}.</p>
    </>
  );
}
