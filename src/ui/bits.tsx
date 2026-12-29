// Small building blocks shared by the screens.
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { BeanLook } from '../app/beanLook';
import type { Undo } from '../app/data';
import { paintStyle } from '../app/tone';
import { tapBack } from '../app/move';
import { readNumber } from '../app/numbers';
import { sentence } from '../app/words';
import { UNDO_MS } from '../config';
import { pyRound } from '../engine';
import { useGhost } from './ghost';
import { Icon, type IconName } from './Icon';
import { nudge } from './jump';
import { Rolling } from './Rolling';
import { onSight } from './seen';

// To the screen before. Opened straight on this one, there is nothing to go back to.
export function useBack(): () => void {
  const navigate = useNavigate();
  return () => {
    tapBack();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };
}

// title: none when the screen shows its own. under: a second, quieter line of the
// title. picture: beside the title. to: where both lead, the page of the coffee.
// back: an address, true for the screen before, or what to do instead.
// look: colours the top of the page like this coffee.
export function Page({ title, under, picture, to, look, back, action, className, children }: { title?: string; under?: string; picture?: ReactNode; to?: string; look?: BeanLook; back?: string | true | (() => void); action?: ReactNode; className?: string; children: ReactNode }) {
  const navigate = useNavigate();
  const toLast = useBack();
  function goBack() {
    if (back === true) return toLast();
    tapBack();
    if (typeof back === 'function') back();
    else if (back) navigate(back);
  }
  const head = (
    <>
      {picture}
      {title && <h1>{title}{under && <small>{to ? <Link to={to}>{under}<Icon name="next" /></Link> : under}</small>}</h1>}
    </>
  );
  return (
    <main className={['page', look && 'washed-over', look?.own && 'own', className].filter(Boolean).join(' ')} style={look?.own ? paintStyle(look.own) : undefined} data-process={look?.process ?? undefined}>
      <header className="page-head">
        {back && (
          <button type="button" className="icon-button" aria-label="Back" onClick={goBack}>
            <Icon name="back" />
          </button>
        )}
        {to ? <div className="to-coffee">{head}</div> : head}
        {action}
      </header>
      {children}
    </main>
  );
}

// id: lets a short tag elsewhere on the screen jump to this banner.
export function Banner({ tone = 'note', id, children }: { tone?: 'note' | 'warn' | 'error'; id?: string; children: ReactNode }) {
  return <div id={id} tabIndex={id ? -1 : undefined} className={`banner ${tone}`} role={tone === 'error' ? 'alert' : undefined}>{children}</div>;
}

// The browser's own words for what went wrong, for whoever K asks for help.
export const Technical = ({ error, children }: { error: Error; children?: ReactNode }) => <details className="technical"><summary>Details</summary>{children}<p>{error.message}</p></details>;

export function NotSaved({ error }: { error: Error }) {
  return (
    <Banner tone="error">
      <span>Not saved. What you entered is still here, so try again.</span>
      <Technical error={error}><p>If it keeps failing, your phone may be out of space.</p></Technical>
    </Banner>
  );
}

// What just happened, and a way back. The line under it runs out with the time.
export function UndoStrip({ undo, onDone }: { undo: Undo; onDone: () => void }) {
  const strip = useRef<HTMLDivElement>(null);
  useGhost(strip, 'undo-away');
  return (
    <div ref={strip} className="undo" role="status" style={{ '--ms': `${UNDO_MS}ms` } as CSSProperties}>
      <span>{undo.text}</span>
      <button type="button" onClick={() => { undo.run(); onDone(); }}>Undo</button>
    </div>
  );
}

export function Field({ label, hint, error, mark, children }: { label: string; hint?: ReactNode; error?: string; mark?: ReactNode; children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId();
  const notes = hint || error ? `${id}-notes` : undefined;
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {mark}
      </div>
      {children({ id, 'aria-describedby': notes, ...(error ? { 'aria-invalid': true as const } : {}) })}
      {notes && (
        <div id={notes}>
          {hint && <p className="hint">{hint}</p>}
          {error && <p className="error-text">{error}</p>}
        </div>
      )}
    </div>
  );
}

// Looks through a list. The search key of the phone's keyboard puts the keyboard away.
export const SearchField = ({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (text: string) => void }) => (
  <div className="field"><input type="search" enterKeyHint="search" autoComplete="off" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></div>
);

export function NumberField({ label, unit, value, onChange, hint, error, mark }: { label: string; unit?: string; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string; mark?: ReactNode }) {
  return (
    <Field label={label} hint={hint} error={error} mark={mark}>
      {(p) => (
        <div className="with-unit">
          <input {...p} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
          {unit && <span aria-hidden="true">{unit}</span>}
        </div>
      )}
    </Field>
  );
}

// A number read off the scale. The big buttons are for wet hands: one tap when it
// went as planned, or a few to count up or down from the plan.
export function WeightField({ label, planned, value, onChange, hint, error }: { label: string; planned: number; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const by = (step: number) => () => {
    onChange(String(Math.max(0, pyRound((readNumber(value) ?? planned) + step, 1))));
    nudge(box.current, step * 5);
  };
  return (
    <div className="weight">
      <Field label={label} hint={hint} error={error}>
        {(p) => (
          <div className="stepper">
            <button type="button" className="button" aria-label="1 g less" onClick={by(-1)}><Icon name="less" /></button>
            <div ref={box} className="with-unit">
              <input {...p} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
              <span aria-hidden="true">g</span>
            </div>
            <button type="button" className="button" aria-label="1 g more" onClick={by(1)}><Icon name="more" /></button>
          </div>
        )}
      </Field>
      <button type="button" className="button" aria-pressed={readNumber(value) === planned} onClick={() => { onChange(String(planned)); nudge(box.current, 0, -6); }}>{planned} g, as planned</button>
    </div>
  );
}

// Which way something last went along a row, so that end of it can go first.
export function useWay(at: number): 'left' | 'right' {
  const [last, setLast] = useState<{ at: number; way: 'left' | 'right' }>({ at, way: 'right' });
  if (at !== last.at) setLast({ at, way: at > last.at ? 'right' : 'left' });
  return last.way;
}

// One choice out of a few, as a row of buttons. Real radio inputs underneath,
// so the keyboard and VoiceOver treat it as one question.
export function Choice<T extends string | number>({ label, hideLabel, options, value, onChange, error }: { label: string; hideLabel?: boolean; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; error?: string }) {
  const name = useId();
  const at = options.findIndex((o) => o.value === value);
  const way = useWay(at);
  const [had] = useState(at >= 0);
  return (
    <fieldset className="choice" aria-invalid={error ? true : undefined}>
      <legend className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
      <div className="choice-row" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`, '--of': options.length, '--at': at } as CSSProperties}>
        {at >= 0 && <i className={had ? 'thumb' : 'thumb lands'} data-way={way} aria-hidden="true" />}
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="error-text">{error}</p>}
    </fieldset>
  );
}

// Any number out of several, as chips over real tick boxes.
export function Chips<T extends string>({ label, options, value, onChange, error }: { label: string; options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; error?: string }) {
  return (
    <fieldset className="chips">
      <legend>{label}</legend>
      <div className="chip-row">
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="checkbox"
              checked={value.includes(o.value)}
              onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="error-text">{error}</p>}
    </fieldset>
  );
}

export function Tick({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="tick">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <svg viewBox="0 0 26 26" aria-hidden="true"><path d="m7 13.5 4.2 4.2L19 9" pathLength="1" /></svg>
      <span>{label}</span>
    </label>
  );
}

// The settings a shot or brew was made with: one line to check at a glance, open
// to change. It opens by itself when an answer inside needs fixing.
export function WhatYouUsed({ line, open, wrong, children }: { line: string; open: boolean; wrong: boolean; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (wrong) box.current!.open = true; }, [wrong]);
  return (
    <details ref={box} className="card used" open={open}>
      <summary><span>What you used<small>{sentence(line)}</small></span></summary>
      {children}
    </details>
  );
}

// The heading of a section, with its icon.
// A card with a heading wakes up row by row, once K sees it (motion.css).
const wakes = (h2: HTMLElement | null) => onSight(h2?.closest<HTMLElement>('.card') ?? null);
export const Heading = ({ icon, children }: { icon: IconName; children: ReactNode }) => <h2 ref={wakes} className="heading"><Icon name={icon} />{children}</h2>;

// One row of a list of facts.
export const Fact = ({ icon, name, children }: { icon: IconName; name: string; children: ReactNode }) => <div><dt><Icon name={icon} />{name}</dt><dd>{children}</dd></div>;

// of: the recipe it belongs to. When that changes, its numbers roll.
export function Stat({ of, icon, label, value, note }: { of: string; icon?: IconName; label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      <dt>{icon && <Icon name={icon} />}{label}</dt>
      <dd>
        <span className="figure"><Rolling of={`${of} ${label}`} value={value} /></span>
        {note && <span className="stat-note">{note}</span>}
      </dd>
    </div>
  );
}
