import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { saveEditedBrew } from '../app/actions';
import { answersFromBrew, answersFromBrewDraft, keepBrewing, readBrewDraft, saveBrewDraft, totalSeconds, type BrewAnswers, type BrewDraft } from '../app/brewDraft';
import { useData } from '../app/data';
import { activeFilterAnchor } from '../app/filterLearning';
import { isAbove, readNumber } from '../app/numbers';
import { bagTitle, clock, dial, DRAWDOWN, range } from '../app/words';
import { KEEP_TIMING_MS } from '../config';
import { defaultRules, DRAWDOWNS, drawdownFromTime, totalTimeRange } from '../engine';
import { isFrozen } from '../storage/bags';
import { db, newId } from '../storage/db';
import type { Brew } from '../storage/types';
import { Banner, Choice, Field, NumberField, Page, WhatYouUsed } from '../ui/bits';
import { TasteQuestions } from '../ui/TasteQuestions';

export function BrewForm() {
  const { id } = useParams();
  const data = useData();
  const saved = id ? data.brews.find((b) => b.id === id) : undefined;
  const draft = id ? null : readBrewDraft(data.bags);
  if (id ? !saved : !draft) return <Navigate to={id ? '/history' : '/'} replace />;
  return <Form key={id ?? 'new'} saved={saved} draft={draft} />;
}

type NumberKey = 'dose_g' | 'water_g' | 'water_temp_c' | 'grind_setting' | 'grind_rpm';

function Form({ saved, draft: opened }: { saved?: Brew; draft: BrewDraft | null }) {
  const data = useData();
  const navigate = useNavigate();
  const [draft] = useState(opened); // as it was when the form opened
  const recipeId = saved?.recipe_id ?? draft!.recipe_id;
  const { plan } = saved ?? draft!;
  const target = totalTimeRange(recipeId, plan);
  const [a, setA] = useState<BrewAnswers>(() => (saved ? answersFromBrew(saved) : answersFromBrewDraft(draft!)));
  const [problems, setProblems] = useState<Partial<Record<NumberKey | 'minutes' | 'drawdown' | 'extraction' | 'strength', string>>>({});
  const [saving, setSaving] = useState(false);
  // Kept as they are given, like the answers about a shot.
  useEffect(() => { if (draft && !saving) saveBrewDraft({ ...draft, answers: a }); }, [draft, a, saving]);

  // An answer takes its own problem away.
  const answer = (answers: Partial<BrewAnswers>) => {
    setA((old) => ({ ...old, ...answers }));
    setProblems((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in answers) && !(key === 'minutes' && 'seconds' in answers))));
  };
  const set = (key: NumberKey | 'minutes' | 'seconds') => (v: string) => answer({ [key]: v });

  const total = totalSeconds(a);
  const guess = isAbove(total, 0) ? drawdownFromTime(total, recipeId, plan) : null;
  const drawdown = a.drawdown ?? guess;
  const endedAt = draft?.started_at != null && draft.total_time_s !== null ? draft.started_at + draft.total_time_s * 1000 : null;
  const early = endedAt !== null && target !== null && total === draft!.total_time_s && draft!.total_time_s! < target[0] && Date.now() - endedAt < KEEP_TIMING_MS;
  const { dial: turns, rpm } = defaultRules.gear.grinder;
  const cups = data.settings.taste_calibration;
  const calibrated = saved ? saved.taste.calibrated_user : cups !== null && !cups.swapped;
  const isAnchor = saved !== undefined && activeFilterAnchor(data.log.filter)?.brew_id === saved.id;

  async function save(e: FormEvent) {
    e.preventDefault();
    const n = { dose_g: readNumber(a.dose_g), water_g: readNumber(a.water_g), water_temp_c: readNumber(a.water_temp_c), grind_setting: readNumber(a.grind_setting), grind_rpm: readNumber(a.grind_rpm) };
    const p: typeof problems = {};
    if (total !== null && !isAbove(total, 0)) p.minutes = 'Enter the time in minutes and seconds, or leave both empty.';
    if (!drawdown) p.drawdown = 'Pick how it drained.';
    if (!isAbove(n.dose_g, 0)) p.dose_g = 'Enter the coffee in grams.';
    if (!isAbove(n.water_g, 0)) p.water_g = 'Enter the water in grams.';
    if (!(isAbove(n.water_temp_c, 0) && n.water_temp_c <= 100)) p.water_temp_c = 'Enter a temperature up to 100 °C.';
    if (n.grind_setting === null || !(n.grind_setting >= turns.min && n.grind_setting <= turns.max)) p.grind_setting = `Enter a dial setting from ${turns.min} to ${turns.max}.`;
    if (n.grind_rpm !== null && !(n.grind_rpm >= rpm.min && n.grind_rpm <= rpm.max)) p.grind_rpm = `Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`;
    if (a.extraction === null) p.extraction = 'Pick how it tasted.';
    if (a.strength === null) p.strength = 'Pick how strong it was.';
    setProblems(p);
    if (Object.keys(p).length > 0) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid] input, input[aria-invalid]')?.scrollIntoView({ block: 'center' }));
      return;
    }

    setSaving(true);
    const made = {
      dose_g: n.dose_g!, water_g: n.water_g!, water_temp_c: n.water_temp_c!, grind_setting: n.grind_setting!, total_time_s: total, drawdown: drawdown!, notes: a.notes.trim(),
      taste: { extraction: a.extraction!, strength: a.strength!, flags: a.flags, ...(calibrated === undefined ? {} : { calibrated_user: calibrated }) },
    };
    const withRpm = n.grind_rpm === null ? {} : { grind_rpm: n.grind_rpm };
    if (saved) {
      const { grind_rpm: _old, ...rest } = saved;
      await saveEditedBrew({ ...rest, ...made, ...withRpm }, data);
      navigate(`/brews/${saved.id}`, { replace: true });
      return;
    }

    const d = draft!;
    const bag = data.bags.find((b) => b.id === d.bag_id)!;
    const frozen = isFrozen(bag);
    const { brewer } = data.log.filter.gear;
    const brew: Brew = {
      id: newId(), recommendation_id: newId(), bean_id: bag.bean_id, bag_id: bag.id, recipe_id: recipeId, brewer, filter_paper: data.settings.filter_paper,
      // When it was brewed, not when this form was saved.
      timestamp: new Date(d.started_at ?? Date.now()).toISOString(), plan: d.plan, ...made, ...withRpm,
      bean_state: frozen ? 'frozen' : 'room', frozen, days_off_roast: d.recommendation.days_off_roast ?? 0, storage_temp_c: data.settings.storage_temp_c, open_date: bag.open_date,
    };
    await db.transaction('rw', db.brews, db.recommendations, async () => {
      await db.recommendations.add({ id: brew.recommendation_id, bag_id: bag.id, created_at: d.recommendation.created_at, recommendation: d.recommendation });
      await db.brews.add(brew);
    });
    saveBrewDraft(null);
    navigate(`/brews/${brew.id}`, { replace: true });
  }

  const bagOf = data.bags.find((b) => b.id === (saved?.bag_id ?? draft!.bag_id));
  const grind = readNumber(a.grind_setting);
  const used = `Grind ${grind === null ? 'missing' : dial(grind)}, ${a.dose_g || '?'} g of coffee, ${a.water_g || '?'} g of water at ${a.water_temp_c || '?'} °C`;
  return (
    <Page title={saved ? 'Edit brew' : 'Log the brew'} back={saved ? true : '/'} className="no-tabs">
      <p className="subtitle">{bagTitle(data.beans.get(bagOf?.bean_id ?? ''), data.roasters)}</p>
      {isAnchor && <Banner>This brew is your filter anchor, so what you change here changes the anchor too. If it's no longer balanced, the anchor is removed.</Banner>}
      <form onSubmit={(e) => void save(e)} noValidate>
        <section className="card">
          <fieldset aria-invalid={problems.minutes ? true : undefined}>
            <legend>Total time, until it had drained</legend>
            <div className="two">
              <NumberField label="Minutes" unit="min" value={a.minutes} onChange={set('minutes')} />
              <NumberField label="Seconds" unit="s" value={a.seconds} onChange={set('seconds')} />
            </div>
            {problems.minutes && <p className="error-text">{problems.minutes}</p>}
          </fieldset>
          {early && <p className="hint">Stopped too soon? <button type="button" className="link" onClick={() => { saveBrewDraft(keepBrewing({ ...draft!, answers: a })); navigate('/brew', { replace: true }); }}>Keep timing this brew</button></p>}
          <Choice label="How did it drain?" options={DRAWDOWNS.map((value) => ({ value, label: DRAWDOWN[value] }))} value={drawdown} onChange={(picked) => answer({ drawdown: picked })} error={problems.drawdown} />
          {target && <p className="hint">{a.drawdown === null && guess ? `Filled in from your time: this brew should take ${target.map(clock).join('-')}. Change it if it looked different.` : `This brew should take ${target.map(clock).join('-')} in all.`}</p>}
        </section>
        <TasteQuestions drink="coffee" value={a} onChange={answer} problems={problems} swapped={cups?.swapped === true} />
        <section className="card">
          <Field label="Notes">{(p) => <textarea {...p} rows={2} value={a.notes} onChange={(e) => answer({ notes: e.target.value })} />}</Field>
        </section>
        <WhatYouUsed line={used} open={saved !== undefined} wrong={Boolean(problems.dose_g ?? problems.grind_setting ?? problems.water_g ?? problems.water_temp_c ?? problems.grind_rpm)}>
          <div className="two">
            <NumberField label="Coffee" unit="g" value={a.dose_g} onChange={set('dose_g')} error={problems.dose_g} />
            <NumberField label="Grinder dial" value={a.grind_setting} onChange={set('grind_setting')} error={problems.grind_setting} />
            <NumberField label="Water" unit="g" value={a.water_g} onChange={set('water_g')} error={problems.water_g} />
            <NumberField label="Water temperature" unit="°C" value={a.water_temp_c} onChange={set('water_temp_c')} error={problems.water_temp_c} />
          </div>
          <NumberField label="Grinder RPM" value={a.grind_rpm} onChange={set('grind_rpm')} error={problems.grind_rpm} hint={range([rpm.min, rpm.max], 'RPM')} />
        </WhatYouUsed>
        {Object.keys(problems).length > 0 && <Banner tone="error">Some answers are missing. They're marked in red above.</Banner>}
        <div className="action-bar"><button type="submit" className="button primary" disabled={saving}>{saved ? 'Save changes' : 'Save brew'}</button></div>
      </form>
    </Page>
  );
}
