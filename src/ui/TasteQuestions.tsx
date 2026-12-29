import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { tasteLook } from '../app/tasteLook';
import { EXTRACTION, EXTRACTION_ENDS, FLAG, STRENGTH, STRENGTH_ENDS } from '../app/words';
import type { TasteFlag } from '../engine';
import { Chips } from './bits';
import { jump } from './jump';
import { TasteCup } from './TasteCup';
import { TasteHelp, TasteTable } from './TasteHelp';
import { TasteScale } from './TasteScale';

export interface TasteAnswers {
  extraction: number | null;
  strength: number | null;
  flags: TasteFlag[];
}

// The taste part of the shot form and the brew form. swapped: K called sour
// bitter in the reference cups, so the help is always there.
export function TasteQuestions({ drink, value, onChange, problems, swapped, hint, children }: { drink: 'espresso' | 'coffee'; value: TasteAnswers; onChange: (v: Partial<TasteAnswers>) => void; problems: { extraction?: string; strength?: string }; swapped: boolean; hint?: ReactNode; children?: ReactNode }) {
  const [help, setHelp] = useState(false);
  const cup = useRef<HTMLSpanElement>(null);
  // The lemon, the bean or the chocolate jumps in itself. A strength is a drop of coffee.
  function intoTheCup({ target }: FormEvent) {
    const mark = (target as Element).closest('.scale-row label')?.querySelector('.taste-mark > *, .bars');
    if (mark) jump(mark, cup.current!, mark.matches('.bars') ? dropOf(Number((target as HTMLInputElement).value)) : undefined);
  }
  return (
    <section className="card taste" onChange={intoTheCup}>
      <div className="section-head"><h2 className="with-cup"><TasteCup ref={cup} drink={drink} extraction={value.extraction} strength={value.strength} more={value.flags.length} />Taste</h2><button type="button" className="link" onClick={() => setHelp(true)}>What do these mean?</button></div>
      {hint}
      {swapped && <TasteTable />}
      <TasteScale kind="extraction" label="Sour or bitter?" options={EXTRACTION} ends={EXTRACTION_ENDS} value={value.extraction} onChange={(extraction) => onChange({ extraction })} error={problems.extraction} />
      <TasteScale kind="strength" label="How strong?" options={STRENGTH} ends={STRENGTH_ENDS} value={value.strength} onChange={(strength) => onChange({ strength })} error={problems.strength} />
      <Chips label="Anything else? (optional)" options={Object.entries(FLAG).map(([v, label]) => ({ value: v as TasteFlag, label }))} value={value.flags} onChange={(flags) => onChange({ flags })} />
      {children}
      <TasteHelp drink={drink} open={help} onClose={() => setHelp(false)} />
    </section>
  );
}

function dropOf(strength: number): HTMLElement {
  const drop = document.createElement('i');
  drop.className = 'coffee-drop';
  drop.style.setProperty('--dark', String(tasteLook(null, strength).dark));
  return drop;
}
