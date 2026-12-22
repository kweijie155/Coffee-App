import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { saveEditedShot } from '../app/actions';
import { useData } from '../app/data';
import { activeAnchor } from '../app/learning';
import { isAbove, readNumber } from '../app/numbers';
import { sessionState } from '../app/session';
import { answersFromDraft, answersFromShot, keepTiming, readDraft, saveDraft, tastedInFor, type Cue, type ShotAnswers } from '../app/shotDraft';
import { bagTitle, DRINK, EXTRACTION, EXTRACTION_ENDS, FEED, FLAG, FLUSH, range, STRENGTH, STRENGTH_ENDS, TASTED_IN } from '../app/words';
import { KEEP_TIMING_MS } from '../config';
import { defaultRules, DRINK_TYPES, isSteamedMilk, type DrinkType, type FeedMethod, type FlushLevel, type TasteFlag } from '../engine';
import { basketRating, isFrozen } from '../storage/bags';
import { db, newId } from '../storage/db';
import type { Shot } from '../storage/types';
import { Banner, Chips, Choice, Field, NumberField, Page, Tick, WeightField } from '../ui/bits';
import { TasteHelp, TasteTable } from '../ui/TasteHelp';
import { TasteScale } from '../ui/TasteScale';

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
  const [draft] = useState(opened); // as it was when the form opened
  const plan = saved?.plan ?? draft!.plan;
  const [a, setA] = useState<ShotAnswers>(() => (saved ? answersFromShot(saved) : answersFromDraft(draft!, data.settings)));
  const change = (answers: Partial<ShotAnswers>) => setA((old) => ({ ...old, ...answers }));
  const [help, setHelp] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<NumberKey | 'extraction' | 'strength', string>>>({});
  const [saving, setSaving] = useState(false);
  // A new shot's answers are kept as they are given, so a stray tap or a closed
  // app loses nothing. Not while saving, which would bring the draft back.
  useEffect(() => { if (draft && !saving) saveDraft({ ...draft, answers: a }); }, [draft, a, saving]);

  const fixed = (key: keyof typeof problems) => setProblems(({ [key]: _fixed, ...rest }) => rest);
  const set = (key: NumberKey) => (v: string) => {
    change({ [key]: v });
    fixed(key);
  };
  // The app's own timer starts at lever up. A typed time may come from a scale.
  const timed = saved ? (saved.timer_source === 'app' ? saved.time_s : null) : draft!.time_s;
  const typedTime = timed === null || readNumber(a.time_s) !== timed;
  const early = draft?.lever_up_at != null && draft.time_s !== null && draft.time_s < draft.time_window_s[0] && !typedTime && Date.now() - draft.lever_up_at < KEEP_TIMING_MS;
  const { dial, rpm } = defaultRules.gear.grinder;
  const levels = defaultRules.esp.tca_mapping.flush_levels;
  // Could K tell sour from bitter in the reference cups? Kept with each taste.
  const cups = data.settings.taste_calibration;
  const calibrated = saved?.taste ? saved.taste.calibrated_user : cups !== null && !cups.swapped;
  const isAnchor = saved !== undefined && activeAnchor(data.log, saved.feed_method)?.shot_id === saved.id;

  async function save(e: FormEvent) {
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
    if (n.grind_setting === null || !(n.grind_setting >= dial.min && n.grind_setting <= dial.max)) p.grind_setting = `Enter a dial setting from ${dial.min} to ${dial.max}.`;
    if (n.grind_rpm !== null && !(n.grind_rpm >= rpm.min && n.grind_rpm <= rpm.max)) p.grind_rpm = `Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`;
    if (!a.choked && a.extraction === null) p.extraction = 'Pick how it tasted.';
    if (!a.choked && a.strength === null) p.strength = 'Pick how strong it was.';
    setProblems(p);
    if (Object.keys(p).length > 0) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid] input, input[aria-invalid]')?.scrollIntoView({ block: 'center' }));
      return;
    }

    setSaving(true);
    const pulled = {
      dose_g: n.dose_g!, yield_g: n.yield_g!, time_s: n.time_s!, first_drip_s: n.first_drip_s, grind_setting: n.grind_setting!,
      timer_source: typedTime ? a.clock : ('app' as const), feed_method: a.feed_method, tca_preset: a.tca_preset, flush_level: a.flush_level, flush_s: levels[a.flush_level].extra_s, drink_type: a.drink, notes: a.notes.trim(),
      taste: a.choked ? null : { extraction: a.extraction!, strength: a.strength!, flags: a.flags, tasted_in: a.tasted_in, ...(calibrated === undefined ? {} : { calibrated_user: calibrated }) },
      spurts: a.cues.includes('spurts'), uneven_side: a.cues.includes('uneven_side'), channeling_seen: a.cues.includes('channeling_seen'),
    };
    if (saved) {
      const { grind_rpm: _old, ...rest } = saved;
      await saveEditedShot({ ...rest, ...pulled, ...(n.grind_rpm === null ? {} : { grind_rpm: n.grind_rpm }) }, data);
      navigate(`/shots/${saved.id}`, { replace: true });
      return;
    }

    const d = draft!;
    const bag = data.bags.find((b) => b.id === d.bag_id)!;
    // When the shot was pulled, not when this form was saved.
    const pulledAt = d.lever_up_at === null ? new Date() : new Date(d.lever_up_at);
    const session = sessionState(data.shots, data.events, pulledAt);
    const frozen = isFrozen(bag);
    const shot: Shot = {
      id: newId(), recommendation_id: newId(), bean_id: bag.bean_id, bag_id: bag.id, timestamp: pulledAt.toISOString(), plan: d.plan, ...pulled,
      ...(n.grind_rpm === null ? {} : { grind_rpm: n.grind_rpm }),
      puck_prep: data.settings.puck_screen ? ['puck_screen'] : [], basket_rated_g: basketRating(data.settings), basket_id: data.settings.basket_id,
      bean_state: frozen ? 'frozen' : 'room', frozen, days_off_roast: d.recommendation.days_off_roast ?? 0,
      storage_temp_c: data.settings.storage_temp_c, open_date: bag.open_date, warmup_minutes: session.warmupMinutes,
      idle_minutes_before_shot: session.minutesSinceShot === null ? null : Math.floor(session.minutesSinceShot),
      milk_drinks_before_shot: session.milkDrinksBefore, session_shot_index: session.nextShotIndex, flow_control: 'none', preinfusion_mode: 'stock',
    };
    await db.transaction('rw', db.shots, db.recommendations, async () => {
      await db.recommendations.add({ id: shot.recommendation_id, bag_id: bag.id, created_at: d.recommendation.created_at, recommendation: d.recommendation });
      await db.shots.add(shot);
    });
    saveDraft(null);
    navigate(`/shots/${shot.id}`, { replace: true });
  }

  const bagOf = data.bags.find((b) => b.id === (saved?.bag_id ?? draft!.bag_id));
  return (
    <Page title={saved ? 'Edit shot' : 'Log the shot'} back={saved ? true : '/'} className="no-tabs">
      <p className="subtitle">{bagTitle(data.beans.get(bagOf?.bean_id ?? ''), data.roasters)}</p>
      {isAnchor && <Banner>This shot is your grinder anchor, so what you change here changes the anchor too. If it's no longer balanced, the anchor is removed.</Banner>}
      <form onSubmit={(e) => void save(e)} noValidate>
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
          <section className="card taste">
            <div className="section-head"><h2>Taste</h2><button type="button" className="link" onClick={() => setHelp(true)}>What do these mean?</button></div>
            {isSteamedMilk(a.drink) && <p className="hint">Taste a spoonful straight before adding milk. Milk hides sourness.</p>}
            {cups?.swapped && <TasteTable />}
            <TasteScale kind="extraction" label="Sour or bitter?" options={EXTRACTION} ends={EXTRACTION_ENDS} value={a.extraction} onChange={(extraction) => { change({ extraction }); fixed('extraction'); }} error={problems.extraction} />
            <TasteScale kind="strength" label="How strong?" options={STRENGTH} ends={STRENGTH_ENDS} value={a.strength} onChange={(strength) => { change({ strength }); fixed('strength'); }} error={problems.strength} />
            <Chips label="Anything else? (optional)" options={Object.entries(FLAG).map(([value, label]) => ({ value: value as TasteFlag, label }))} value={a.flags} onChange={(flags) => change({ flags })} />
            <Choice label="How did you taste it?" options={Object.entries(TASTED_IN).map(([value, label]) => ({ value: value as ShotAnswers['tasted_in'], label }))} value={a.tasted_in} onChange={(tasted_in) => change({ tasted_in })} />
          </section>
        )}

        <section className="card">
          <Chips label="What did you see? (optional)" options={CUES} value={a.cues} onChange={(cues) => change({ cues })} />
          <Field label="Notes">{(p) => <textarea {...p} rows={2} value={a.notes} onChange={(e) => change({ notes: e.target.value })} />}</Field>
        </section>

        <section className="card">
          <h2>What you used</h2>
          <p className="hint">Filled in from the recipe. Change anything you did differently.</p>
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
        </section>
        {Object.keys(problems).length > 0 && <Banner tone="error">Some answers are missing. They're marked in red above.</Banner>}
        <div className="action-bar"><button type="submit" className="button primary" disabled={saving}>{saved ? 'Save changes' : 'Save shot'}</button></div>
      </form>
      <TasteHelp open={help} onClose={() => setHelp(false)} />
    </Page>
  );
}
