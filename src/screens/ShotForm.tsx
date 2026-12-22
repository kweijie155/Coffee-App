import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { saveEditedShot } from '../app/actions';
import { useData } from '../app/data';
import { activeAnchor } from '../app/learning';
import { isAbove, readNumber } from '../app/numbers';
import { sessionState } from '../app/session';
import { readDraft, saveDraft } from '../app/shotDraft';
import { bagTitle, DRINK, EXTRACTION, FEED, FLAG, FLUSH, range, STRENGTH, TASTED_IN } from '../app/words';
import { defaultRules, DRINK_TYPES, isSteamedMilk, type DrinkType, type FeedMethod, type FlushLevel, type Taste, type TasteFlag } from '../engine';
import { basketRating, isFrozen } from '../storage/bags';
import { db, newId } from '../storage/db';
import type { Shot } from '../storage/types';
import { Banner, Chips, Choice, Field, NumberField, Page, Tick } from '../ui/bits';
import { TasteHelp, TasteTable } from '../ui/TasteHelp';

type Cue = 'spurts' | 'uneven_side' | 'channeling_seen';
const CUES: { value: Cue; label: string }[] = [
  { value: 'spurts', label: 'Spurts' }, { value: 'uneven_side', label: 'One side runs faster' }, { value: 'channeling_seen', label: 'Channeling seen' },
];
const tastedInFor = (drink: DrinkType): NonNullable<Taste['tasted_in']> =>
  drink === 'straight' ? 'straight' : drink.startsWith('iced') ? 'iced' : 'milk';

export function ShotForm() {
  const { id } = useParams();
  const data = useData();
  const saved = id ? data.shots.find((s) => s.id === id) : undefined;
  const draft = id ? null : readDraft(data.bags);
  if (id ? !saved : !draft) return <Navigate to={id ? '/history' : '/'} replace />;
  return <Form key={id ?? 'new'} saved={saved} draft={draft} />;
}

function Form({ saved, draft }: { saved?: Shot; draft: ReturnType<typeof readDraft> }) {
  const data = useData();
  const navigate = useNavigate();
  const plan = saved?.plan ?? draft!.plan;
  const from = saved ?? { ...plan, yield_g: null, time_s: draft!.time_s, first_drip_s: draft!.first_drip_s, feed_method: data.settings.feed_method, grind_rpm: data.settings.espresso_rpm ?? undefined, drink_type: draft!.drink };
  const text = (n: number | null | undefined) => (n == null ? '' : String(n));

  const [values, setValues] = useState({
    yield_g: text(from.yield_g), time_s: text(from.time_s), first_drip_s: text(from.first_drip_s), dose_g: text(from.dose_g),
    grind_setting: text(from.grind_setting), grind_rpm: text(from.grind_rpm), notes: saved?.notes ?? '',
  });
  const [preset, setPreset] = useState(from.tca_preset);
  const [flush, setFlush] = useState<FlushLevel>(from.flush_level);
  const [feed, setFeed] = useState<FeedMethod>(from.feed_method);
  const [drink, setDrink] = useState<DrinkType>(from.drink_type);
  const [choked, setChoked] = useState(saved !== undefined && saved.taste === null);
  const [extraction, setExtraction] = useState<number | null>(saved?.taste?.extraction ?? null);
  const [strength, setStrength] = useState<number | null>(saved?.taste?.strength ?? null);
  const [flags, setFlags] = useState<TasteFlag[]>(saved?.taste?.flags ?? []);
  const [cues, setCues] = useState<Cue[]>(CUES.map((c) => c.value).filter((c) => saved?.[c]));
  const [tastedIn, setTastedIn] = useState(saved?.taste?.tasted_in ?? tastedInFor(from.drink_type));
  const [clock, setClock] = useState<'lever_up' | 'first_drip'>(saved?.timer_source === 'first_drip' ? 'first_drip' : 'lever_up');
  const [help, setHelp] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<keyof typeof values | 'extraction' | 'strength', string>>>({});
  const [saving, setSaving] = useState(false);

  const fixed = (key: keyof typeof problems) => setProblems(({ [key]: _fixed, ...rest }) => rest);
  const set = (key: keyof typeof values) => (v: string) => {
    setValues((old) => ({ ...old, [key]: v }));
    fixed(key);
  };
  // The app's own timer starts at lever up. A typed time may come from a scale.
  const timed = saved ? (saved.timer_source === 'app' ? saved.time_s : null) : draft!.time_s;
  const typedTime = timed === null || readNumber(values.time_s) !== timed;
  const { dial, rpm } = defaultRules.gear.grinder;
  const levels = defaultRules.esp.tca_mapping.flush_levels;
  // Could K tell sour from bitter in the reference cups? Kept with each taste.
  const cups = data.settings.taste_calibration;
  const calibrated = saved?.taste ? saved.taste.calibrated_user : cups !== null && !cups.swapped;
  const isAnchor = saved !== undefined && activeAnchor(data.log, saved.feed_method)?.shot_id === saved.id;

  async function save(e: FormEvent) {
    e.preventDefault();
    const n = {
      yield_g: readNumber(values.yield_g), time_s: readNumber(values.time_s), first_drip_s: readNumber(values.first_drip_s),
      dose_g: readNumber(values.dose_g), grind_setting: readNumber(values.grind_setting), grind_rpm: readNumber(values.grind_rpm),
    };
    const p: typeof problems = {};
    if (!(isAbove(n.yield_g, 0) || (choked && n.yield_g === 0))) p.yield_g = 'Enter the weight in the cup, in grams.';
    if (!isAbove(n.time_s, 0)) p.time_s = 'Enter the shot time in seconds.';
    if (n.first_drip_s !== null && !(isAbove(n.first_drip_s, 0) && ((typedTime && clock === 'first_drip') || n.first_drip_s < (n.time_s ?? 0)))) p.first_drip_s = 'This must be shorter than the whole shot. Leave it empty if you missed it.';
    if (!isAbove(n.dose_g, 0)) p.dose_g = 'Enter the dose in grams.';
    if (n.grind_setting === null || !(n.grind_setting >= dial.min && n.grind_setting <= dial.max)) p.grind_setting = `Enter a dial setting from ${dial.min} to ${dial.max}.`;
    if (n.grind_rpm !== null && !(n.grind_rpm >= rpm.min && n.grind_rpm <= rpm.max)) p.grind_rpm = `Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`;
    if (!choked && extraction === null) p.extraction = 'Pick how it tasted.';
    if (!choked && strength === null) p.strength = 'Pick how strong it was.';
    setProblems(p);
    if (Object.keys(p).length > 0) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid] input, input[aria-invalid]')?.scrollIntoView({ block: 'center' }));
      return;
    }

    setSaving(true);
    const pulled = {
      dose_g: n.dose_g!, yield_g: n.yield_g!, time_s: n.time_s!, first_drip_s: n.first_drip_s, grind_setting: n.grind_setting!,
      timer_source: typedTime ? clock : ('app' as const), feed_method: feed, tca_preset: preset, flush_level: flush, flush_s: levels[flush].extra_s, drink_type: drink, notes: values.notes.trim(),
      taste: choked ? null : { extraction: extraction!, strength: strength!, flags, tasted_in: tastedIn, ...(calibrated === undefined ? {} : { calibrated_user: calibrated }) },
      spurts: cues.includes('spurts'), uneven_side: cues.includes('uneven_side'), channeling_seen: cues.includes('channeling_seen'),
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
    <Page title={saved ? 'Edit shot' : 'Log the shot'} back={saved ? true : '/'}>
      <p className="subtitle">{bagTitle(data.beans.get(bagOf?.bean_id ?? ''), data.roasters)}</p>
      {isAnchor && <Banner>This shot is your grinder anchor, so what you change here changes the anchor too. If it's no longer balanced, the anchor is removed.</Banner>}
      <form onSubmit={(e) => void save(e)} noValidate>
        <section className="card">
          <NumberField label="Yield" unit="g" value={values.yield_g} onChange={set('yield_g')} error={problems.yield_g} hint={`Weight in the cup. The target was ${plan.yield_g} g.`} />
          <div className="two">
            <NumberField label="Time" unit="s" value={values.time_s} onChange={set('time_s')} error={problems.time_s} />
            <NumberField label="First drip" unit="s" value={values.first_drip_s} onChange={set('first_drip_s')} error={problems.first_drip_s} />
          </div>
          {typedTime && values.time_s !== '' && <Choice label="What started the clock?" options={[{ value: 'lever_up', label: 'Lever up' }, { value: 'first_drip', label: 'First drip' }]} value={clock} onChange={setClock} />}
          <Tick label="It choked, nothing to taste" checked={choked} onChange={setChoked} />
        </section>

        {!choked && (
          <section className="card taste">
            <div className="section-head"><h2>Taste</h2><button type="button" className="link" onClick={() => setHelp(true)}>What do these mean?</button></div>
            {isSteamedMilk(drink) && <p className="hint">Taste a spoonful straight before adding milk. Milk hides sourness.</p>}
            {cups?.swapped && <TasteTable />}
            <Choice label="Sour or bitter?" options={EXTRACTION} value={extraction} onChange={(v) => { setExtraction(v); fixed('extraction'); }} error={problems.extraction} />
            <Choice label="How strong?" options={STRENGTH} value={strength} onChange={(v) => { setStrength(v); fixed('strength'); }} error={problems.strength} />
            <Chips label="Anything else? (optional)" options={Object.entries(FLAG).map(([value, label]) => ({ value: value as TasteFlag, label }))} value={flags} onChange={setFlags} />
            <Choice label="How did you taste it?" options={Object.entries(TASTED_IN).map(([value, label]) => ({ value: value as typeof tastedIn, label }))} value={tastedIn} onChange={setTastedIn} />
          </section>
        )}

        <section className="card">
          <Chips label="What did you see? (optional)" options={CUES} value={cues} onChange={setCues} />
          <Field label="Notes">{(p) => <textarea {...p} rows={2} value={values.notes} onChange={(e) => set('notes')(e.target.value)} />}</Field>
        </section>

        <section className="card">
          <h2>What you used</h2>
          <p className="hint">Filled in from the recipe. Change anything you did differently.</p>
          <div className="two">
            <NumberField label="Dose" unit="g" value={values.dose_g} onChange={set('dose_g')} error={problems.dose_g} />
            <NumberField label="Grind" value={values.grind_setting} onChange={set('grind_setting')} error={problems.grind_setting} />
          </div>
          <Choice label="TCA preset" options={Object.keys(defaultRules.esp.tca_mapping.preset_temps_c_nominal).map((n) => ({ value: Number(n), label: n }))} value={preset} onChange={setPreset} />
          <Choice label="Extra flush after the stream runs steady" options={(Object.keys(levels) as FlushLevel[]).map((l) => ({ value: l, label: `${FLUSH[l]}: ${levels[l].extra_s ? `+${levels[l].extra_s}\u00a0s` : 'none'}` }))} value={flush} onChange={setFlush} />
          <Choice label="How you fed the beans" options={Object.entries(FEED).map(([value, label]) => ({ value: value as FeedMethod, label }))} value={feed} onChange={setFeed} />
          <div className="two">
            <Field label="Drink">{(p) => (
              <select {...p} value={drink} onChange={(e) => { const d = e.target.value as DrinkType; setDrink(d); setTastedIn(tastedInFor(d)); }}>
                {DRINK_TYPES.map((d) => <option key={d} value={d}>{DRINK[d]}</option>)}
              </select>
            )}</Field>
            <NumberField label="Grinder RPM" value={values.grind_rpm} onChange={set('grind_rpm')} error={problems.grind_rpm} hint={range([rpm.min, rpm.max], 'RPM')} />
          </div>
        </section>
        {Object.keys(problems).length > 0 && <Banner tone="error">Some answers are missing. They're marked in red above.</Banner>}
        <div className="action-bar"><button type="submit" className="button primary" disabled={saving}>{saved ? 'Save changes' : 'Save shot'}</button></div>
      </form>
      <TasteHelp open={help} onClose={() => setHelp(false)} />
    </Page>
  );
}
