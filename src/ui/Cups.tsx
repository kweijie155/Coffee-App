import { useState } from 'react';
import { scoreCups } from '../app/setup';
import { unbroken } from '../app/words';
import { defaultRules } from '../engine';
import type { TasteCalibration } from '../storage/types';
import { Banner, Choice } from './bits';
import { TasteTable } from './TasteHelp';
import { ThreeCups } from './ThreeCups';

const { cups, minutes } = defaultRules.tasting.reference_cups;
const CALLS = cups.map((c) => ({ value: c.id, label: c.label }));
const NUMBERS = cups.map((_, i) => ({ value: i + 1, label: String(i + 1) }));
const PLACES = ['Left cup', 'Middle cup', 'Right cup'];
const place = (i: number) => PLACES[i] ?? `Cup ${i + 1} from the left`;
const blank = (): (string | null)[] => cups.map(() => null);

// Exercise B in 10-tasting-and-feedback.md: name three reference cups without
// knowing which is which. The numbers underneath come last, so K can't see the
// answers while tasting.
export function Cups({ onDone }: { onDone: (result: TasteCalibration) => void }) {
  const [step, setStep] = useState<'make' | 'taste' | 'reveal'>('make');
  const [calls, setCalls] = useState(blank);
  const [numbers, setNumbers] = useState<(number | null)[]>(() => cups.map(() => null));
  const at = <T,>(list: T[], i: number, value: T) => list.map((old, j) => (j === i ? value : old));
  const allDifferent = new Set(numbers).size === numbers.length;

  if (step === 'make') {
    return (
      <div className="guide">
        <ThreeCups at="make" />
        <p>About {minutes} minutes. You taste three cups without knowing which is which, so the app knows how far to trust "sour" and "bitter".</p>
        <h2>1. Make the cups</h2>
        <ol>{cups.map((c) => <li key={c.id}><strong>{c.label}.</strong> {unbroken(c.recipe)}.</li>)}</ol>
        <h2>2. Hide them</h2>
        <p>Use three cups that look the same. Write 1, 2 or 3 underneath, to match the list. Then shuffle them with your eyes closed, or ask someone else to, and put them in a row.</p>
        <button type="button" className="button primary" onClick={() => setStep('taste')}>They're ready</button>
      </div>
    );
  }
  if (step === 'taste') {
    return (
      <div className="guide">
        <ThreeCups at="taste" calls={calls} />
        <h2>3. Taste and name each one</h2>
        <p>Close your eyes for each sip, because the tea is darker than the others. Drink some water in between, and don't look underneath yet.</p>
        {cups.map((c, i) => <Choice key={c.id} label={place(i)} options={CALLS} value={calls[i]} onChange={(v) => setCalls(at(calls, i, v))} />)}
        <button type="button" className="button primary" disabled={calls.includes(null)} onClick={() => setStep('reveal')}>Next</button>
      </div>
    );
  }
  return (
    <div className="guide">
      <ThreeCups at="look" numbers={numbers} />
      <h2>4. Look underneath</h2>
      <p>Which number is under each cup?</p>
      {cups.map((c, i) => <Choice key={c.id} label={place(i)} options={NUMBERS} value={numbers[i]} onChange={(v) => setNumbers(at(numbers, i, v))} />)}
      {!numbers.includes(null) && !allDifferent && <p className="error-text">Two cups have the same number. Check underneath again.</p>}
      <button
        type="button"
        className="button primary"
        disabled={numbers.includes(null) || !allDifferent}
        onClick={() => {
          const answers = numbers.map((n, i) => ({ cup: cups[n! - 1].id, called: calls[i]! }));
          onDone({ at: new Date().toISOString(), answers, ...scoreCups(answers) });
        }}
      >
        See how I did
      </button>
    </div>
  );
}

export function CupsResult({ result }: { result: TasteCalibration }) {
  const name = (id: string) => cups.find((c) => c.id === id)?.label.toLowerCase() ?? id;
  const wrong = result.answers.filter((a) => a.cup !== a.called);
  return (
    <>
      <Banner tone={result.swapped ? 'warn' : 'note'}>
        <strong>{result.score} of {result.answers.length} right</strong>
        {wrong.length === 0 && <span>You can tell them apart, so the app can trust how you describe a shot.</span>}
        {wrong.map((a) => <span key={a.cup}>You called the {name(a.cup)} cup {name(a.called)}.</span>)}
        {result.swapped && <span>Sour and bitter lead to opposite changes, so the table below will show each time you log a taste.</span>}
      </Banner>
      {result.swapped && <TasteTable />}
    </>
  );
}
