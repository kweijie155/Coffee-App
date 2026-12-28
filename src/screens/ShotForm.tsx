import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { saveEditedShot, saveNewShot, type PulledShot } from '../app/actions';
import { beanLook } from '../app/beanLook';
import { useData } from '../app/data';
import { activeAnchor } from '../app/learning';
import { isAbove, readNumber } from '../app/numbers';
import { useSaving } from '../app/saving';
import { answersFromDraft, answersFromShot, keepTiming, readDraft, saveDraft, tastedInFor, type Cue, type ShotAnswers } from '../app/shotDraft';
import { bagTitle, dial, DRINK, FEED, FLUSH, range, TASTED_IN } from '../app/words';
import { KEEP_TIMING_MS } from '../config';
import { defaultRules, DRINK_TYPES, isSteamedMilk, type DrinkType, type FeedMethod, type FlushLevel } from '../engine';
import type { Shot } from '../storage/types';
import { Banner, Chips, Choice, Field, NotSaved, NumberField, Page, Tick, WeightField, WhatYouUsed, useBack } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { TasteQuestions } from '../ui/TasteQuestions';

const CUES: { value: Cue; label: string }[] = [
  { value: 'spurts', label: 'Spurts' }, { value: 'uneven_side', label: 'One side runs faster' }, { value: 'channeling_seen', label: 'Channeling seen' },
];
type NumberKey = 'yield_g' | 'time_s' | 'first_drip_s' | 'dose_g' | 'grind_setting' | 'grind_rpm';

export function ShotForm() {
  const { id } = useParams();
  const data = useData();
  const saved = id ? data.shots.find((s) => s.id === id) : undefined;
  const draft = id ? null : readDraft(data.bags);
  if (id ? !saved : !draft) return <Navigate to={id ? '/history' : '/'} replace />;
  return <Form key={id ?? 'new'} saved={saved} draft={draft} />;
}

function Form({ saved, draft: opened }: { saved?: Shot; draft: ReturnType<typeof readDraft> }) {
  const data = useData();
  const navigate = useNavigate();
  const toLast = useBack();
  const [draft] = useState(opened); // as it was when the form opened
  const plan = saved?.plan ?? draft!.plan;
  const [a, setA] = useState<ShotAnswers>(() => (saved ? answersFromShot(saved) : answersFromDraft(draft!)));
  const change = (answers: Partial<ShotAnswers>) => setA((old) => ({ ...old, ...answers }));
  const [problems, setProblems] = useState<Partial<Record<NumberKey | 'extraction' | 'strength', string>>>({});
  const { saving, failed, save: store } = useSaving();
  // A new shot's answers are kept as they are given, so a stray tap or a closed
  // app loses nothing. Not while saving, which would bring the draft back.
  useEffect(() => { if (draft && !saving) saveDraft({ ...draft, answers: a }); }, [draft, a, saving]);

  // An answer takes its own problem away.
  const answer = (answers: Partial<ShotAnswers>) => {
    change(answers);
    setProblems((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in answers))));
  };
  const set = (key: NumberKey) => (v: string) => answer({ [key]: v });
  // The app's own timer starts at lever up. A typed time may come from a scale.
  const timed = saved ? (saved.timer_source === 'app' ? saved.time_s : null) : draft!.time_s;
  const typedTime = timed === null || readNumber(a.time_s) !== timed;
  const early = draft?.lever_up_at != null && draft.time_s !== null && draft.time_s < draft.time_window_s[0] && !typedTime && Date.now() - draft.lever_up_at < KEEP_TIMING_MS;
  const { dial: turns, rpm } = defaultRules.gear.grinder;
  const levels = defaultRules.esp.tca_mapping.flush_levels;
  // Could K tell sour from bitter in the reference cups? Kept with each taste.
  const cups = data.settings.taste_calibration;
  const calibrated = saved?.taste ? saved.taste.calibrated_user : cups !== null && !cups.swapped;
  const isAnchor = saved !== undefined && activeAnchor(data.log, saved.feed_method)?.shot_id === saved.id;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = {
      yield_g: readNumber(a.yield_g), time_s: readNumber(a.time_s), first_drip_s: readNumber(a.first_drip_s),
      dose_g: readNumber(a.dose_g), grind_setting: readNumber(a.grind_setting), grind_rpm: readNumber(a.grind_rpm),
    };
    const p: typeof problems = {};
    if (!(isAbove(n.yield_g, 0) || (a.choked && n.yield_g === 0))) p.yield_g = 'Enter the weight in the cup, in grams.';
    if (!isAbove(n.time_s, 0)) p.time_s = 'Enter the shot time in seconds.';
    if (n.first_drip_s !== null && !(isAbove(n.first_drip_s, 0) && ((typedTime && a.clock === 'first_drip') || n.first_drip_s < (n.time_s ?? 0)))) p.first_drip_s = 'This must be shorter than the whole shot. Leave it empty if you missed it.';
    if (!isAbove(n.dose_g, 0)) p.dose_g = 'Enter the dose in grams.';
    if (n.grind_setting === null || !(n.grind_setting >= turns.min && n.grind_setting <= turns.max)) p.grind_setting = `Enter a dial setting from ${turns.min} to ${turns.max}.`;
    if (n.grind_rpm !== null && !(n.grind_rpm >= rpm.min && n.grind_rpm <= rpm.max)) p.grind_rpm = `Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`;
    if (!a.choked && a.extraction === null) p.extraction = 'Pick how it tasted.';
    if (!a.choked && a.strength === null) p.strength = 'Pick how strong it was.';
    setProblems(p);
    if (Object.keys(p).length > 0) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid] input, input[aria-invalid]')?.scrollIntoView({ block: 'center' }));
      return;
    }

    const pulled: PulledShot = {
      dose_g: n.dose_g!, yield_g: n.yield_g!, time_s: n.time_s!, first_drip_s: n.first_drip_s, grind_setting: n.grind_setting!, ...(n.grind_rpm === null ? {} : { grind_rpm: n.grind_rpm }),
      timer_source: typedTime ? a.clock : 'app', feed_method: a.feed_method, tca_preset: a.tca_preset, flush_level: a.flush_level, flush_s: levels[a.flush_level].extra_s, drink_type: a.drink, notes: a.notes.trim(),
      taste: a.choked ? null : { extraction: a.extraction!, strength: a.strength!, flags: a.flags, tasted_in: a.tasted_in, ...(calibrated === undefined ? {} : { calibrated_user: calibrated }) },
      spurts: a.cues.includes('spurts'), uneven_side: a.cues.includes('uneven_side'), channeling_seen: a.cues.includes('channeling_seen'),
    };
    const id = await store(async () => {
      if (!saved) return saveNewShot(draft!, pulled, data);
      const { grind_rpm: _old, ...rest } = saved;
      await saveEditedShot({ ...rest, ...pulled }, data);
      return saved.id;
    });
    if (id && saved) toLast();
    else if (id) navigate(`/shots/${id}`, { replace: true });
  }

  const bagOf = data.bags.find((b) => b.id === (saved?.bag_id ?? draft!.bag_id));
  const bean = data.beans.get(bagOf?.bean_id ?? '');
  const grind = readNumber(a.grind_setting);
  const used = `Grind ${grind === null ? 'missing' : dial(grind)}, ${a.dose_g || '?'} g in, preset ${a.tca_preset}, ${FLUSH[a.flush_level].toLowerCase()} flush${a.drink === 'straight' ? '' : `. ${DRINK[a.drink]}`}`;
  return (
    <Page
      title={saved ? 'Edit shot' : 'Log the shot'} under={bagTitle(bean, data.roasters)} back={saved ? true : '/'} className="no-tabs" look={bean && beanLook(bean)}
      picture={bean && <CoffeePicture look={beanLook(bean)} fly={`${saved ? `log:${saved.id} ` : ''}bag:${bagOf?.id}`} />}
    >
      {draft && !draft.gear && <Banner>You started this shot before the app was updated. Its basket, puck screen and room temperature are taken from your settings now.</Banner>}
      {isAnchor && <Banner>This shot is your grinder anchor, so what you change here changes the anchor too. If it's no longer balanced, the anchor is removed.</Banner>}
      <form onSubmit={(e) => void submit(e)} noValidate>
        <section className="card">
          <WeightField label="Yield, the weight in the cup" planned={plan.yield_g} value={a.yield_g} onChange={set('yield_g')} error={problems.yield_g} />
          <div className="two">
            <NumberField label="Time" unit="s" value={a.time_s} onChange={set('time_s')} error={problems.time_s} />
            <NumberField label="First drip" unit="s" value={a.first_drip_s} onChange={set('first_drip_s')} error={problems.first_drip_s} />
          </div>
          {early && <p className="hint">Stopped too soon? <button type="button" className="link" onClick={() => { saveDraft(keepTiming({ ...draft!, answers: a })); navigate('/timer', { replace: true }); }}>Keep timing this shot</button></p>}
          {typedTime && a.time_s !== '' && <Choice label="What started the clock?" options={[{ value: 'lever_up', label: 'Lever up' }, { value: 'first_drip', label: 'First drip' }]} value={a.clock} onChange={(clock) => change({ clock })} />}
          <Tick label="It choked, nothing to taste" checked={a.choked} onChange={(choked) => change({ choked })} />
        </section>

        {!a.choked && (
          <TasteQuestions
            drink="espresso" value={a} onChange={answer} problems={problems} swapped={cups?.swapped === true}
            hint={isSteamedMilk(a.drink) && <p className="hint">Taste a spoonful straight before adding milk. Milk hides sourness.</p>}
          >
            <Choice label="How did you taste it?" options={Object.entries(TASTED_IN).map(([value, label]) => ({ value: value as ShotAnswers['tasted_in'], label }))} value={a.tasted_in} onChange={(tasted_in) => change({ tasted_in })} />
          </TasteQuestions>
        )}

        <section className="card">
          <Chips label="What did you see? (optional)" options={CUES} value={a.cues} onChange={(cues) => change({ cues })} />
          <Field label="Notes">{(p) => <textarea {...p} rows={2} value={a.notes} onChange={(e) => change({ notes: e.target.value })} />}</Field>
        </section>

        <WhatYouUsed line={used} open={saved !== undefined} wrong={Boolean(problems.dose_g ?? problems.grind_setting ?? problems.grind_rpm)}>
          <div className="two">
            <NumberField label="Dose" unit="g" value={a.dose_g} onChange={set('dose_g')} error={problems.dose_g} />
            <NumberField label="Grinder dial" value={a.grind_setting} onChange={set('grind_setting')} error={problems.grind_setting} />
          </div>
          <Choice label="TCA preset" options={Object.keys(defaultRules.esp.tca_mapping.preset_temps_c_nominal).map((n) => ({ value: Number(n), label: n }))} value={a.tca_preset} onChange={(tca_preset) => change({ tca_preset })} />
          <Choice label="Extra flush after the stream runs steady" options={(Object.keys(levels) as FlushLevel[]).map((l) => ({ value: l, label: `${FLUSH[l]}: ${levels[l].extra_s ? `+${levels[l].extra_s}\u00a0s` : 'none'}` }))} value={a.flush_level} onChange={(flush_level) => change({ flush_level })} />
          <Choice label="How you fed the beans" options={Object.entries(FEED).map(([value, label]) => ({ value: value as FeedMethod, label }))} value={a.feed_method} onChange={(feed_method) => change({ feed_method })} />
          <div className="two">
            <Field label="Drink">{(p) => (
              <select {...p} value={a.drink} onChange={(e) => { const drink = e.target.value as DrinkType; change({ drink, tasted_in: tastedInFor(drink) }); }}>
                {DRINK_TYPES.map((d) => <option key={d} value={d}>{DRINK[d]}</option>)}
              </select>
            )}</Field>
            <NumberField label="Grinder RPM" value={a.grind_rpm} onChange={set('grind_rpm')} error={problems.grind_rpm} hint={range([rpm.min, rpm.max], 'RPM')} />
          </div>
        </WhatYouUsed>
        {Object.keys(problems).length > 0 && <Banner tone="error">Some answers are missing. They're marked in red above.</Banner>}
        <div className="action-bar">{failed && <NotSaved error={failed} />}<button type="submit" className="button primary" disabled={saving}>{saved ? 'Save changes' : 'Save shot'}</button></div>
      </form>
    </Page>
  );
}
