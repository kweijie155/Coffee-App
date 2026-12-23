import { useState } from 'react';
import { isAbove, readNumber } from '../app/numbers';
import { unbroken } from '../app/words';
import { coinTest, defaultRules, doseLimits, type CoinMark } from '../engine';
import type { Settings } from '../storage/types';
import { Choice, NumberField } from './bits';

const { coin_test } = defaultRules.gear.machine.baskets;
const MARKS: { value: CoinMark; label: string }[] = [{ value: 'none', label: 'No mark' }, { value: 'slight', label: 'Slight mark' }, { value: 'deep', label: 'Deep mark' }];
type Size = Partial<Pick<Settings, 'basket_rated_g' | 'max_dose_passing_coin_test_g'>>;

// How much coffee the basket is made for: the number stamped on it, or the coin
// test from 02-espresso.md.
export function BasketSize({ stamped, puckScreen, start = null, onSave }: { stamped: number | null; puckScreen: boolean; start?: 'stamped' | 'coin' | null; onSave: (size: Size) => void }) {
  const [how, setHow] = useState(start);
  const [text, setText] = useState(stamped === null ? '' : String(stamped));
  const [problem, setProblem] = useState('');

  function saveStamped() {
    const n = readNumber(text);
    if (isAbove(n, 0)) onSave({ basket_rated_g: Math.round(n * 10) / 10 });
    else setProblem('Enter the size in grams, for example 18.');
  }
  return (
    <>
      <Choice label="Is there a size stamped on your basket?" options={[{ value: 'stamped', label: 'Yes' }, { value: 'coin', label: 'No, or not sure' }]} value={how} onChange={setHow} />
      {how === 'stamped' && (
        <>
          <NumberField label="Size" unit="g" value={text} onChange={(v) => { setText(v); setProblem(''); }} error={problem} hint="Look on the rim or the outside wall of the basket." />
          <button type="button" className="button primary" onClick={saveStamped}>Save the size</button>
        </>
      )}
      {how === 'coin' && <CoinTest stamped={stamped} puckScreen={puckScreen} onSave={(max_dose_passing_coin_test_g) => onSave({ max_dose_passing_coin_test_g })} />}
    </>
  );
}

// One dose at a time, starting low. A basket with a stamped size is tested
// around that size instead of the usual doses.
function CoinTest({ stamped, puckScreen, onSave }: { stamped: number | null; puckScreen: boolean; onSave: (dose: number) => void }) {
  const [results, setResults] = useState<{ dose_g: number; mark: CoinMark }[]>([]);
  const { next, largest } = coinTest(results, stamped === null ? coin_test.doses_g : [doseLimits(stamped)[0], stamped, doseLimits(stamped)[1]]);
  const roomy = stamped !== null && largest !== null && largest > stamped;
  return (
    <div className="guide" aria-live="polite">
      {next !== null && (
        <>
          <h2>{unbroken(`Coin test: ${next} g`)}</h2>
          <ol>
            <li>{unbroken(`Dose ${next} g at your usual espresso grind, then tamp.`)}</li>
            <li>{puckScreen ? 'Put the puck screen on, and lay' : 'Lay'} {unbroken(`a clean coin about ${coin_test.coin_mm} mm thick on top.`)}</li>
            <li>Lock the portafilter in, don't brew, and take it out again.</li>
          </ol>
          <Choice label={unbroken(`What did the coin do at ${next} g?`)} options={MARKS} value={null} onChange={(mark) => setResults([...results, { dose_g: next, mark }])} />
          <p className="hint">A slight mark is right. A deep mark means there's too much coffee. No mark means there's extra room, which is fine.</p>
        </>
      )}
      {next === null && largest !== null && (
        <>
          <h2>{unbroken(`${largest} g fits your basket`)}</h2>
          <p>{roomy
            ? unbroken(`So there's room to spare. Your recipes stay at ${stamped} g, the size stamped on it.`)
            : 'That\'s the largest dose that didn\'t leave a deep mark, so your recipes will be built around it.'}</p>
          <button type="button" className="button primary" onClick={() => onSave(largest)}>{roomy ? 'Save the test' : `Use ${largest} g`}</button>
        </>
      )}
      {next === null && largest === null && <p>No dose fitted. Check that nothing is stuck under the shower screen, then start again.</p>}
      {results.length > 0 && (
        <>
          <p className="hint">So far: {results.map((r) => `${r.dose_g} g, ${MARKS.find((m) => m.value === r.mark)!.label.toLowerCase()}`).join('; ')}.</p>
          <button type="button" className="link" onClick={() => setResults([])}>Start the test again</button>
        </>
      )}
    </div>
  );
}
