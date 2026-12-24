import { Children, type ReactNode } from 'react';

// Things to do one after the other. at: the one to do now, those before it are done.
// titled: each one starts with its name, not with a button.
export function Steps({ at, titled = false, children }: { at: number; titled?: boolean; children: ReactNode }) {
  return (
    <ol className={titled ? 'ask titled' : 'ask'}>
      {Children.map(children, (step, n) => (
        <li data-step={n < at ? 'done' : n === at ? 'now' : 'later'}>
          <svg className="ask-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.6 3.6 7.4-8" pathLength="1" /></svg>
          {step}
        </li>
      ))}
    </ol>
  );
}
