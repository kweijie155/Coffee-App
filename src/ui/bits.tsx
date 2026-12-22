// Small building blocks shared by the screens.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { Undo } from '../app/data';
import { readNumber } from '../app/numbers';
import { pyRound } from '../engine';
import { Icon } from './Icon';

// back: an address, true for the screen before, or what to do instead.
export function Page({ title, back, action, className, children }: { title: string; back?: string | true | (() => void); action?: ReactNode; className?: string; children: ReactNode }) {
  const navigate = useNavigate();
  function goBack() {
    if (typeof back === 'function') back();
    else if (typeof back === 'string') navigate(back);
    // Opened straight on this screen, there is nothing to go back to.
    else if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  }
  return (
    <main className={className ? `page ${className}` : 'page'}>
      <header className="page-head">
        {back && (
          <button type="button" className="icon-button" aria-label="Back" onClick={goBack}>
            <Icon name="back" />
          </button>
        )}
        <h1>{title}</h1>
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

// What just happened, and a way back.
export function UndoStrip({ undo, onDone }: { undo: Undo; onDone: () => void }) {
  return <div className="undo" role="status"><span>{undo.text}</span><button type="button" onClick={() => { undo.run(); onDone(); }}>Undo</button></div>;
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
  const by = (step: number) => () => onChange(String(Math.max(0, pyRound((readNumber(value) ?? planned) + step, 1))));
  return (
    <div className="weight">
      <Field label={label} hint={hint} error={error}>
        {(p) => (
          <div className="stepper">
            <button type="button" className="button" aria-label="1 g less" onClick={by(-1)}><Icon name="less" /></button>
            <div className="with-unit">
              <input {...p} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
              <span aria-hidden="true">g</span>
            </div>
            <button type="button" className="button" aria-label="1 g more" onClick={by(1)}><Icon name="more" /></button>
          </div>
        )}
      </Field>
      <button type="button" className="button" aria-pressed={readNumber(value) === planned} onClick={() => onChange(String(planned))}>{planned} g, as planned</button>
    </div>
  );
}

// One choice out of a few, as a row of buttons. Real radio inputs underneath,
// so the keyboard and VoiceOver treat it as one question.
export function Choice<T extends string | number>({ label, hideLabel, options, value, onChange, error }: { label: string; hideLabel?: boolean; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; error?: string }) {
  const name = useId();
  return (
    <fieldset className="choice" aria-invalid={error ? true : undefined}>
      <legend className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
      <div className="choice-row" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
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
      <span>{label}</span>
    </label>
  );
}

// A panel over the screen. The browser's own dialog keeps focus inside it and
// closes it with Escape.
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="sheet-body">
          <header>
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        <span className="figure">{value}</span>
        {note && <span className="stat-note">{note}</span>}
      </dd>
    </div>
  );
}

// The stretch of the grinder's dial around a setting, with the last shot's
// setting marked when it changes. Only a picture of numbers shown as text.
export function DialStrip({ value, previous }: { value: number; previous?: number }) {
  const half = 0.6;
  const x = (v: number) => 150 + ((v - value) / half) * 140;
  const first = Math.ceil((value - half) * 10);
  const marks = Array.from({ length: 13 }, (_, i) => (first + i) / 10).filter((v) => v >= 0 && Math.abs(v - value) <= half + 1e-9);
  const moved = previous !== undefined && previous !== value && Math.abs(previous - value) <= half;
  return (
    <svg className="dial" viewBox="0 0 300 52" aria-hidden="true">
      {marks.map((v) => {
        const whole = Math.abs(v * 2 - Math.round(v * 2)) < 1e-9;
        return (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1="8" y2={whole ? 24 : 18} />
            {whole && <text x={x(v)} y="48">{v.toFixed(1)}</text>}
          </g>
        );
      })}
      {moved && (
        <>
          <circle className="dial-old" cx={x(previous)} cy="5" r="3.5" />
          <line className="dial-move" x1={x(previous)} x2="150" y1="5" y2="5" />
        </>
      )}
      <path className="dial-now" d="M150 27 143 0h14z" />
    </svg>
  );
}
