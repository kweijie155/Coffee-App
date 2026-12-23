import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from '../app/data';
import { scrollToTop } from '../app/scroll';
import { unbroken } from '../app/words';
import { defaultRules } from '../engine';
import { changeSettings } from '../storage/db';
import type { TasteCalibration } from '../storage/types';
import { Cups, CupsResult } from '../ui/Cups';
import { Page } from '../ui/bits';

const { shot_ladder: ladder, strength_ladder: strength } = defaultRules.tasting;
const { dose_g } = defaultRules.esp.default_recipe;
const list = (items: (string | number)[]) => `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

// The three exercises in 10-tasting-and-feedback.md. Only the cups are scored;
// the other two are for K's own palate.
export function TasteCheck() {
  const { settings } = useData();
  const [result, setResult] = useState<TasteCalibration | null>(null);
  function done(taste_calibration: TasteCalibration) {
    setResult(taste_calibration);
    void changeSettings({ taste_calibration });
    scrollToTop();
  }
  return (
    <Page title="Taste check" back="/settings">
      <section className="card">
        <h2>Reference cups</h2>
        {result
          ? <><CupsResult result={result} /><div className="buttons"><Link className="button primary" to="/">Back to Today</Link><button type="button" className="button" onClick={() => setResult(null)}>Do it again</button></div></>
          : <Cups onDone={done} />}
      </section>
      {!result && settings.taste_calibration?.swapped && <CupsResult result={settings.taste_calibration} />}
      <h2 className="list-head">Two more, for practice</h2>
      <details className="card">
        <summary>Three-shot ladder: sour to bitter</summary>
        <div className="guide">
          <p>About {ladder.minutes} minutes and three shots of one coffee. The app doesn't score this one.</p>
          <ol>
            <li>Keep the dose and grind the same. Stop the shots at 1:{list(ladder.ratios).replaceAll(', ', ', 1:').replace(' and ', ' and 1:')}. {unbroken(`For ${dose_g} g that's ${list(ladder.ratios.map((r) => Math.round(dose_g * r)))} g.`)}</li>
            <li>Add hot water to the two shorter shots until all three weigh the same.</li>
            <li>Mix them up and taste. The short shot is what sour means. The long one is what bitter and drying mean.</li>
          </ol>
        </div>
      </details>
      <details className="card">
        <summary>Strength: weak or intense</summary>
        <div className="guide">
          <p>{unbroken(`Split one shot into two cups and add ${strength.water_g} g of water to one.`)} Both are equally sour or bitter, but one is weaker. That difference is the second question the app asks. The app doesn't score this one either.</p>
        </div>
      </details>
    </Page>
  );
}
