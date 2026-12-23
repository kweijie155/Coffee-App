import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { applyLabel, checkDraft, draftFrom, draftToBean, emptyForm, newBag, typeField, type BagDraft, type DraftField, type DraftProblems } from '../app/bagDraft';
import { correctRoast, printedLevel, refreshAnchors } from '../app/actions';
import { useData, writeStored } from '../app/data';
import { currentBrewLog } from '../app/filterLearning';
import { currentLog } from '../app/learning';
import type { LogData } from '../app/log';
import { readNumber } from '../app/numbers';
import { dialedBrew, dialedShot } from '../app/plan';
import { useSaving } from '../app/saving';
import { dial, MARKET, PROCESS, PROCESS_SHORT, ROAST, sentence } from '../app/words';
import type { Process, RoastClass } from '../engine';
import { dayOf, localDate, longDate } from '../lib/dates';
import { BLEND, OTHER, originAltitudes, roastFromNotes, ROAST_CLASSES, type Market } from '../parser/glossary';
import { parseLabel, type ParsedLabel } from '../parser/label';
import { db, newId } from '../storage/db';
import type { Bean } from '../storage/types';
import { Banner, Chips, Field, NotSaved, NumberField, Page, Tick } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { Varieties } from '../ui/Varieties';

const ORIGINS = [...Object.keys(originAltitudes()).sort((a, b) => a.localeCompare(b)), BLEND, OTHER];
const SPECIES = ['arabica', 'robusta', 'liberica', 'excelsa'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }));

export function BagForm() {
  const { id } = useParams();
  const data = useData();
  const bag = data.bags.find((b) => b.id === id);
  const bean = bag && data.beans.get(bag.bean_id);
  if (id && (!bag || !bean)) return <Navigate to="/bags" replace />;
  const start = bag && bean ? draftFrom(bean, bag, data.roasters.find((r) => r.id === bean.roaster_id)) : emptyForm;
  return <Form key={id ?? 'new'} start={start} editing={bag && bean ? { bag, bean } : null} />;
}

function Form({ start, editing }: { start: typeof emptyForm; editing: { bag: NonNullable<ReturnType<typeof useData>['bags'][number]>; bean: Bean } | null }) {
  const data = useData();
  const navigate = useNavigate();
  const today = localDate(new Date());
  const [form, setForm] = useState(start);
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<ParsedLabel | null>(null);
  const [again, setAgain] = useState<Bean | null>(null); // a coffee K has bought before
  const [problems, setProblems] = useState<DraftProblems>({});
  const [printed, setPrinted] = useState<RoastClass | null>(null); // the level on the bag, once K took the corrected one
  const { saving, failed, save: store } = useSaving();
  const d = form.draft;
  const set = <K extends DraftField>(field: K) => (value: BagDraft[K]) => {
    setForm((f) => typeField(f, field, value));
    setProblems(({ [field]: _fixed, ...rest }) => rest);
  };

  const roaster = data.roasters.find((r) => r.name.toLowerCase() === d.roaster_name.trim().toLowerCase());
  const matching = d.roaster_name.trim() && !roaster ? data.roasters.filter((r) => r.name.toLowerCase().includes(d.roaster_name.trim().toLowerCase())) : [];
  const market = roaster?.market ?? d.market;
  const theirs = useMemo(() => {
    if (!roaster || editing) return [];
    return [...data.beans.values()]
      .filter((b) => b.roaster_id === roaster.id)
      .map((bean) => ({ bean, last: data.bags.find((b) => b.bean_id === bean.id) }))
      .sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? ''));
  }, [roaster, editing, data]);
  const hint = !d.roast_class || d.guessing ? roastFromNotes(d.tasting_notes) : null;
  // A level that turned out different on this roaster's last coffee (SPEC 5.4).
  const corrected = !editing && !printed && !d.guessing && d.roast_class ? roaster?.roast_corrections?.[d.roast_class] : undefined;
  const sharedBags = editing ? data.bags.filter((b) => b.bean_id === editing.bean.id).length : 0;

  // The last balanced shot and brew of a bag.
  const dialed = (id: string) => ({ shot: dialedShot(currentLog(data.log, id)), brew: dialedBrew(currentBrewLog(data.log.filter, id)) });

  function readLabel() {
    const result = parseLabel(text, { today, market });
    setParsed(result);
    setForm((f) => applyLabel(f, result));
    setProblems({});
  }

  const mark = (field: DraftField): ReactNode => {
    const from = form.fromLabel[field];
    return from && <details className="from-label"><summary>From label</summary><span>"{from.evidence}"</span></details>;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const checked = again ? { ...d, roast_class: again.roast_class_resolved, process: again.process_normalised, species: again.species } : d;
    const p = checkDraft(checked, today, editing ? start.draft : undefined);
    setProblems(p);
    if (Object.keys(p).length > 0) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid]')?.scrollIntoView({ block: 'center' }));
      return;
    }
    const now = new Date();
    const bagId = editing?.bag.id ?? newId();
    const saved = await store(() => db.transaction('rw', db.roasters, db.beans, db.bags, db.anchors, async () => {
      if (again) {
        await db.bags.add(newBag(bagId, again.id, d, now));
        return;
      }
      const name = d.roaster_name.trim();
      let roasterId = roaster?.id ?? null;
      if (name && !roasterId) {
        roasterId = newId();
        await db.roasters.add({ id: roasterId, name, market: d.market });
      } else if (roaster && editing && roaster.market !== d.market) {
        await db.roasters.update(roaster.id, { market: d.market });
      }
      const level = draftToBean(form, { id: editing?.bean.id ?? newId(), created_at: editing?.bean.created_at ?? now.toISOString(), roaster_id: roasterId });
      const dialedIn = editing !== null && data.bags.some((b) => b.bean_id === editing.bean.id && Object.values(dialed(b.id)).some(Boolean));
      const onBag = printedLevel(
        editing && { bean: editing.bean, guessed: start.draft.guessing },
        { level: level.roast_class_resolved, guessed: d.guessing, dialedIn, offered: printed },
      );
      const bean: Bean = { ...level, ...(onBag && { roast_class_printed: onBag }) };
      await db.beans.put(bean);
      if (!editing) {
        await db.bags.add(newBag(bagId, bean.id, d, now));
        return;
      }
      const bag = { ...editing.bag, roast_date: d.roast_date, net_weight_g: readNumber(d.weight_g), best_before: d.best_before.trim() };
      await db.bags.put(bag);
      // An anchor is compared with the coffee it was set on, so it follows.
      const after: LogData = { ...data, beans: new Map(data.beans).set(bean.id, bean), bags: data.bags.map((b) => (b.id === bag.id ? bag : b)) };
      const same = new Set(after.bags.filter((b) => b.bean_id === bean.id).map((b) => b.id));
      await refreshAnchors(after, (a) => same.has(a.bag_id));
      // K knows this coffee now: a balanced shot, and still another roast level
      // than the one printed. Offer it the next time this roaster prints that.
      if (roasterId && dialedIn && onBag && !start.draft.guessing && bean.roast_class_resolved !== editing.bean.roast_class_resolved) {
        const old = data.roasters.find((r) => r.id === roasterId)?.roast_corrections;
        await db.roasters.update(roasterId, { roast_corrections: correctRoast(old, onBag, bean.roast_class_resolved) });
      }
    }).then(() => true));
    if (!saved) return;
    if (editing) navigate(`/bags/${bagId}`, { replace: true });
    else {
      writeStored('bag', bagId);
      navigate('/', { replace: true });
    }
  }

  const roastDate = (
    <Field label="Roast date" error={problems.roast_date} mark={mark('roast_date')} hint={d.roast_date && !problems.roast_date ? longDate(d.roast_date) : undefined}>
      {(p) => <input {...p} type="date" max={today} value={d.roast_date} onChange={(e) => set('roast_date')(e.target.value)} />}
    </Field>
  );
  const weight = <NumberField label="Bag weight" unit="g" value={d.weight_g} onChange={set('weight_g')} error={problems.weight_g} mark={mark('weight_g')} />;
  const saveBar = <div className="action-bar">{failed && <NotSaved error={failed} />}<button type="submit" className="button primary" disabled={saving}>{editing ? 'Save changes' : 'Save bag'}</button></div>;

  if (again) {
    const lastBag = data.bags.find((b) => b.bean_id === again.id);
    const { shot, brew } = lastBag ? dialed(lastBag.id) : { shot: null, brew: null };
    return (
      <Page title="Same coffee, new bag" back={true}>
        <form onSubmit={(e) => void submit(e)} noValidate>
          <section className="card">
            <h2>{[roaster?.name, again.coffee_name || again.origin_country].filter(Boolean).join(', ')}</h2>
            <p>{ROAST[again.roast_class_resolved]}, {PROCESS_SHORT[again.process_normalised].toLowerCase()}{again.origin_country && `, ${again.origin_country}`}</p>
            {(shot || brew) && (
              <Banner>
                <strong>Your last bag was dialed in.</strong>
                {shot && <span>{sentence(`Espresso: grind ${dial(shot.grind_setting)}, ${shot.dose_g} g in, ${shot.yield_g} g out.`)}</span>}
                {brew && <span>{sentence(`Filter: grind ${dial(brew.grind_setting)}, ${brew.dose_g} g of coffee, ${brew.water_g} g of water.`)}</span>}
              </Banner>
            )}
            {roastDate}
            {weight}
            <button type="button" className="link" onClick={() => setAgain(null)}>Not this one, enter a new coffee</button>
          </section>
          {saveBar}
        </form>
      </Page>
    );
  }

  return (
    <Page title={editing ? 'Edit bag' : 'Add a bag'} back={true}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        {sharedBags > 1 && <Banner>You've bought this coffee {sharedBags} times. Changes to the coffee apply to every bag of it; roast date, weight and best before are for this bag only.</Banner>}
        {!editing && <p className="subtitle">To start, a recipe needs the roast level, the process and the roast date.</p>}
        <details className="card paste">
          <summary>Paste label text</summary>
          <p className="hint">In Camera or Photos, press and hold the text on the bag, tap Copy All, then paste it here. What you've typed yourself stays as it is.</p>
          <Field label="Label text">{(p) => <textarea {...p} rows={5} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          <button type="button" className="button" disabled={!text.trim()} onClick={readLabel}>Read the label</button>
          {parsed && <LabelResult parsed={parsed} onPickDate={(iso) => { set('roast_date')(iso); setParsed({ ...parsed, dateChoice: null }); }} />}
        </details>

        <section className="card">
          <Field label="Roaster">
            {(p) => <input {...p} type="text" autoComplete="off" value={d.roaster_name} onChange={(e) => set('roaster_name')(e.target.value)} />}
          </Field>
          {matching.length > 0 && <div className="chip-row">{matching.slice(0, 4).map((r) => <button key={r.id} type="button" className="button small" onClick={() => set('roaster_name')(r.name)}>{r.name}</button>)}</div>}
          {theirs.length > 0 && (
            <div className="theirs">
              <h2>Their coffees</h2>
              <p className="hint">Bought one of these again? Pick it and enter only the new roast date.</p>
              <ul className="list">
                {theirs.map(({ bean, last }) => (
                  <li key={bean.id}>
                    <button type="button" onClick={() => setAgain(bean)}>
                      <span className="row-main">
                        <strong>{bean.coffee_name || bean.origin_country || 'Unnamed coffee'}</strong>
                        <span>{[bean.origin_country, PROCESS_SHORT[bean.process_normalised], ROAST[bean.roast_class_resolved]].filter(Boolean).join(', ')}</span>
                        {last && <span className="row-note">Last bought {dayOf(last.created_at)}</span>}
                      </span>
                      <Icon name="next" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field label="Coffee name">{(p) => <input {...p} type="text" autoComplete="off" value={d.coffee_name} onChange={(e) => set('coffee_name')(e.target.value)} />}</Field>
        </section>

        <section className="card">
          <h2>Needed for a recipe</h2>
          <Field label="Roast level" error={problems.roast_class} mark={mark('roast_class')} hint={hint && `Your tasting notes suggest ${ROAST[hint]}.`}>
            {(p) => (
              <select {...p} value={d.roast_class} onChange={(e) => { setPrinted(null); set('roast_class')(e.target.value as RoastClass); }}>
                <option value="">Choose</option>
                {ROAST_CLASSES.map((r) => <option key={r} value={r}>{ROAST[r]}</option>)}
              </select>
            )}
          </Field>
          {corrected && (
            <Banner>
              <span>{roaster!.name}'s "{ROAST[d.roast_class as RoastClass].toLowerCase()}" turned out to be {ROAST[corrected].toLowerCase()} last time.</span>
              <button type="button" className="button small" onClick={() => { setPrinted(d.roast_class as RoastClass); set('roast_class')(corrected); }}>Use {ROAST[corrected].toLowerCase()}</button>
            </Banner>
          )}
          <Tick label="I'm guessing (it's not on the bag)" checked={d.guessing} onChange={set('guessing')} />
          <Field label="Process" error={problems.process} mark={mark('process')}>
            {(p) => (
              <select {...p} value={d.process} onChange={(e) => set('process')(e.target.value as Process)}>
                <option value="">Choose</option>
                {Object.entries(PROCESS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            )}
          </Field>
          {roastDate}
        </section>

        <section className="card">
          <h2>Optional</h2>
          <Field label="Origin" mark={mark('origin')}>
            {(p) => (
              <select {...p} value={d.origin} onChange={(e) => set('origin')(e.target.value)}>
                <option value="">Not known</option>
                {ORIGINS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            )}
          </Field>
          <div className="two">
            <NumberField label="Altitude from" unit="masl" value={d.altitude_min} onChange={set('altitude_min')} error={problems.altitude_min} />
            <NumberField label="Altitude to" unit="masl" value={d.altitude_max} onChange={set('altitude_max')} error={problems.altitude_max} />
          </div>
          {mark('altitude_min')}
          {d.altitude_defaulted && <p className="hint">Typical for this origin. Change it if the bag says otherwise.</p>}
          <Tick label="Decaf" checked={d.decaf} onChange={set('decaf')} />
          {mark('decaf')}
          <Chips label="Species (at least one)" options={SPECIES} value={d.species} onChange={set('species')} error={problems.species} />
          <Varieties origin={d.origin} picked={d.variety} typed={d.variety_other} onPick={set('variety')} onType={set('variety_other')} />
          {mark('variety')}
          <Field label="Tasting notes" mark={mark('tasting_notes')}>{(p) => <textarea {...p} rows={2} value={d.tasting_notes} onChange={(e) => set('tasting_notes')(e.target.value)} />}</Field>
          {weight}
        </section>

        <details className="card">
          <summary>More details</summary>
          {([['Region', 'region'], ['Producer or farm', 'producer']] as const).map(([label, field]) => (
            <Field key={field} label={label} mark={mark(field)}>{(p) => <input {...p} type="text" autoComplete="off" value={d[field]} onChange={(e) => set(field)(e.target.value)} />}</Field>
          ))}
          <NumberField label="Agtron" value={d.agtron} onChange={set('agtron')} error={problems.agtron} mark={mark('agtron')} hint="A roast colour number a few roasters print." />
          <Field label="Sold for" mark={mark('intended_use')}>
            {(p) => (
              <select {...p} value={d.intended_use} onChange={(e) => set('intended_use')(e.target.value)}>
                <option value="">Not said</option><option value="filter">Filter</option><option value="espresso">Espresso</option><option value="omni">Omni (both)</option>
              </select>
            )}
          </Field>
          <Field label="Roaster's recipe">{(p) => <textarea {...p} rows={2} value={d.roaster_recipe} onChange={(e) => set('roaster_recipe')(e.target.value)} />}</Field>
          <Field label="Best before" mark={mark('best_before')}>{(p) => <input {...p} type="text" autoComplete="off" value={d.best_before} onChange={(e) => set('best_before')(e.target.value)} />}</Field>
          <Field label="Roaster's country" hint="Decides whether 03/04 on a label means 3 April or 4 March.">
            {(p) => (
              <select {...p} value={editing ? d.market : market} disabled={!editing && roaster !== undefined} onChange={(e) => set('market')(e.target.value as Market)}>
                {Object.entries(MARKET).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            )}
          </Field>
          <Field label="Notes">{(p) => <textarea {...p} rows={2} value={d.notes} onChange={(e) => set('notes')(e.target.value)} />}</Field>
        </details>
        {Object.keys(problems).length > 0 && <Banner tone="error">Some fields need a look. They're marked in red above.</Banner>}
        {saveBar}
      </form>
    </Page>
  );
}

function LabelResult({ parsed, onPickDate }: { parsed: ParsedLabel; onPickDate: (iso: string) => void }) {
  const found = Object.keys(parsed.fields).length;
  return (
    <div className="label-result" aria-live="polite">
      <p><strong>{found === 0 ? (parsed.warnings.length > 0 ? 'Nothing filled in.' : 'Nothing recognised.') : `Read ${found} ${found === 1 ? 'detail' : 'details'}.`}</strong> {found > 0 && 'Check the fields marked "From label" below.'}</p>
      {parsed.dateChoice && (
        <div className="date-choice">
          <p>The label says {parsed.dateChoice.evidence}. When was it roasted?</p>
          <div className="buttons">{parsed.dateChoice.options.map((o) => <button key={o.iso} type="button" className="button" onClick={() => onPickDate(o.iso)}>{o.label}</button>)}</div>
        </div>
      )}
      {parsed.dateProblem && <Banner tone="warn">{parsed.dateProblem} Please enter it yourself.</Banner>}
      {parsed.warnings.map((w) => <Banner key={w} tone="warn">{w}</Banner>)}
      {parsed.ignored.length > 0 && <><p><strong>Ignored</strong></p><ul className="ignored">{parsed.ignored.map((i) => <li key={i}>{i}</li>)}</ul></>}
    </div>
  );
}
