import { useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { beanLook, draftLook } from '../app/beanLook';
import { applyLabel, checkDraft, draftFrom, draftToBean, emptyForm, guessFromBeans, knownRoaster, newBag, notOnForm, stillNeeded, toCheck, typedOnly, typeField, type BagDraft, type DraftField, type DraftProblems } from '../app/bagDraft';
import { correctRoast, printedLevel, refreshAnchors } from '../app/actions';
import { useData } from '../app/data';
import { showOnScreen } from '../app/device';
import { currentBrewLog } from '../app/filterLearning';
import { labelFacts, type LabelFact } from '../app/labelFacts';
import { currentLog } from '../app/learning';
import { handed } from '../app/handover';
import type { LogData } from '../app/log';
import { readNumber } from '../app/numbers';
import { putOnCounter } from '../app/picks';
import { dialedBrew, dialedShot } from '../app/plan';
import { isUsed, startsFromBag, withBagRecipes } from '../app/recipes';
import { useSaving } from '../app/saving';
import { dial, MARKET, PROCESS, ROAST, sentence } from '../app/words';
import type { RoastClass } from '../engine';
import { dayOf, localDate, longDate } from '../lib/dates';
import { BLEND, OTHER, originAltitudes, roastFromNotes, type Market } from '../parser/glossary';
import { parseLabel, type ParsedLabel } from '../parser/label';
import { parseRecipes } from '../parser/recipe';
import { roastFromBeans } from '../reader/beans';
import { labelText, type Piece } from '../reader/lines';
import { keepPhoto } from '../reader/photo';
import { db, newId } from '../storage/db';
import { saveBeansPhoto, savePhoto, type KeptBeans, type KeptPhoto } from '../storage/photos';
import type { Bean } from '../storage/types';
import { AskAboutBag } from '../ui/AskAboutBag';
import { Banner, Chips, Field, Heading, NotSaved, NumberField, Page, Tick, useBack } from '../ui/bits';
import { BeansGuess } from '../ui/BeansGuess';
import { CoffeePicture } from '../ui/CoffeePicture';
import { Icon } from '../ui/Icon';
import { showMissing } from '../ui/missing';
import { PasteBox } from '../ui/PasteBox';
import { PhotoCard } from '../ui/PhotoCard';
import { ProcessPicker, RoastPicker } from '../ui/Pickers';
import { ReadRecipes } from '../ui/ReadRecipes';
import { Sheet } from '../ui/Sheet';
import { Varieties } from '../ui/Varieties';
import { onSight } from '../ui/seen';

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
  const toLast = useBack();
  const today = localDate(new Date());
  const [form, setForm] = useState(start);
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<ParsedLabel | null>(null);
  // A coffee K has bought before. The page of a coffee sends its id along.
  const sent = useLocation().state as { again?: string; photo?: string } | null;
  const [again, setAgain] = useState<Bean | null>(() => (sent?.again && data.beans.get(sent.again)) || null);
  const [problems, setProblems] = useState<DraftProblems>({});
  const [printed, setPrinted] = useState<RoastClass | null>(null); // the level on the bag, once K took the corrected one
  const [ticked, setTicked] = useState<boolean | null>(null); // "Start from this recipe", once K touched it
  const [asking, setAsking] = useState(false); // Claude, to read the bag
  const [photo, setPhoto] = useState<Blob | null>(null); // of the bag, to keep with the coffee
  const [beans, setBeans] = useState<KeptBeans | null>(null); // the photo of the beans, to keep too
  const { saving, failed, save: store } = useSaving();
  const [bagId] = useState(() => editing?.bag.id ?? newId());
  const d = form.draft;
  const look = again ? beanLook(again) : { ...draftLook(d), own: editing?.bean.photo?.colour ?? null };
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

  // What the roaster's recipe says, and whether the coffee starts from it.
  const recipes = useMemo(() => parseRecipes(d.roaster_recipe), [d.roaster_recipe]);
  const starts = ticked ?? startsFromBag(editing?.bean ?? null, recipes, d.roaster_recipe === start.draft.roaster_recipe);

  // The last balanced shot and brew of a bag.
  const dialed = (id: string) => ({ shot: dialedShot(currentLog(data.log, id)), brew: dialedBrew(currentBrewLog(data.log.filter, id)) });

  // Fills in what the label says. What K typed stays as it is.
  function readLabel(label: string) {
    let result = parseLabel(label, { today, market });
    // Whether 03/04 is in March or in April depends on whose label it is.
    const theirs = !roaster && result.fields.roaster ? knownRoaster(result.fields.roaster.value, data.roasters)?.market : undefined;
    if (theirs && theirs !== market) result = parseLabel(label, { today, market: theirs });
    setText(label);
    setParsed(result);
    setForm((f) => {
      const read = applyLabel(editing ? f : typedOnly(f), result, data.roasters, [...data.beans.values()]);
      return typeof beans?.light === 'number' && !read.draft.roast_class ? guessFromBeans(read, roastFromBeans(beans.light)) : read;
    });
    setProblems({});
  }
  function showLabel(label: string) {
    readLabel(label);
    requestAnimationFrame(() => showOnScreen('label-result'));
  }
  function readPhoto(pieces: Piece[], adding: boolean) {
    const before = adding ? text : '';
    readLabel([before, labelText(pieces, before)].filter(Boolean).join('\n\n'));
  }

  // Where a field comes from. Saving is K's yes to it, so a saved one isn't in doubt.
  const mark = (field: DraftField): ReactNode => {
    const from = form.fromLabel[field];
    const check = from !== start.fromLabel[field] && toCheck(form, field);
    // A recipe is written the app's own way, so its words aren't those of the bag.
    const words = field === 'roaster_recipe' ? 'In the app\'s own words, so compare it with the bag.' : `"${from?.evidence}"`;
    return from && <details className={check ? 'from-label check' : 'from-label'}><summary id={`from-${field}`}><span>{check ? 'Check this' : 'From label'}</span></summary><span>{words}</span></details>;
  };
  const bought = parsed && d.coffee_name && theirs.find(({ bean }) => bean.coffee_name.toLowerCase() === d.coffee_name.trim().toLowerCase())?.bean;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const checked = again ? { ...d, roast_class: again.roast_class_resolved, process: again.process_normalised, species: again.species } : d;
    const p = checkDraft(checked, today, editing ? start.draft : undefined);
    setProblems(p);
    if (Object.keys(p).length > 0) {
      showMissing();
      return;
    }
    const now = new Date();
    const write = (kept: KeptPhoto | null, keptBeans: KeptBeans | null) => db.transaction('rw', [db.roasters, db.beans, db.bags, db.anchors, db.photos], async () => {
      if (again) {
        await db.bags.add(newBag(bagId, again.id, d, now));
        if (kept) await savePhoto(again.id, kept, now);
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
      const level = draftToBean(form, { ...(editing ? notOnForm(editing.bean) : { id: newId(), created_at: now.toISOString() }), roaster_id: roasterId });
      const dialedIn = editing !== null && data.bags.some((b) => b.bean_id === editing.bean.id && Object.values(dialed(b.id)).some(Boolean));
      const onBag = printedLevel(
        editing && { bean: editing.bean, guessed: start.draft.guessing },
        { level: level.roast_class_resolved, guessed: d.guessing, dialedIn, offered: printed },
      );
      const bean = withBagRecipes({ ...level, ...(onBag && { roast_class_printed: onBag }) }, recipes, { by: name, start: ticked ?? (starts ? null : false), used: (recipe) => isUsed(recipe, data), now });
      await db.beans.put(bean);
      if (kept) await savePhoto(bean.id, kept, now);
      if (keptBeans) await saveBeansPhoto(bean.id, keptBeans, now);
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
    });
    const saved = await store(async () => {
      let lost: string | undefined; // why the photo couldn't be kept
      const kept = photo && await keepPhoto(photo).catch((e) => { lost = String(e); return null; });
      // A phone with too little space for the photos may still have enough for the bag.
      await write(kept, beans).catch((e) => { if (!kept && !beans) throw e; lost = String(e); return write(null, null); });
      return { lost };
    });
    if (!saved) return;
    if (!editing) putOnCounter(bagId);
    // Without its photo, the coffee's own page says so: there K can try again.
    if (saved.lost) navigate(`/bags/${bagId}`, { replace: true, state: saved });
    else if (editing) toLast();
    else navigate('/', { replace: true });
  }

  const roastDate = (
    <Field label="Roast date" error={problems.roast_date} mark={mark('roast_date')} hint={d.roast_date && !problems.roast_date ? longDate(d.roast_date) : undefined}>
      {(p) => <input {...p} type="date" max={today} value={d.roast_date} onChange={(e) => set('roast_date')(e.target.value)} />}
    </Field>
  );
  const weight = <NumberField label="Bag weight" unit="g" value={d.weight_g} onChange={set('weight_g')} error={problems.weight_g} mark={mark('weight_g')} />;
  // The bag fills in along with the form, and goes along to the next screen.
  const saveBar = <div className="action-bar">{failed && <NotSaved error={failed} />}<CoffeePicture look={look} fly={`bag:${bagId}`} /><button type="submit" className="button primary" disabled={saving}>{editing ? 'Save changes' : 'Save bag'}</button></div>;

  if (again) {
    const lastBag = data.bags.find((b) => b.bean_id === again.id);
    const { shot, brew } = lastBag ? dialed(lastBag.id) : { shot: null, brew: null };
    return (
      <Page title={again.coffee_name || again.origin_country || roaster?.name || 'Same coffee'} under="Same coffee, new bag" look={look} back={true}>
        <form onSubmit={(e) => void submit(e)} noValidate>
          <section className="card">
            <p>{roaster && `${roaster.name}. `}{ROAST[again.roast_class_resolved]}, {PROCESS[again.process_normalised].toLowerCase()}{again.origin_country && `, ${again.origin_country}`}</p>
            {again.buy_again === false && <p>You said you wouldn't buy it again.</p>}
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

  const reading = (
    <>
      <PhotoCard look={look} brought={handed(sent?.photo)} onRead={readPhoto} onAnswer={showLabel} onPhoto={setPhoto} onAsk={() => setAsking(true)}>
        {parsed && (
          <>
            <LabelResult parsed={parsed} facts={labelFacts(form)} needed={stillNeeded(d)} onPickDate={(iso) => { set('roast_date')(iso); setParsed({ ...parsed, dateChoice: null }); }} />
            {bought && (
              <div className="bought">
                <CoffeePicture look={beanLook(bought)} />
                <p><strong>You've bought this coffee before.</strong> {bought.buy_again === false ? 'You said you wouldn\'t buy it again.' : 'Your grind for it is still here.'}</p>
                <button type="button" className="button" onClick={() => setAgain(bought)}>New bag of the same coffee</button>
              </div>
            )}
          </>
        )}
      </PhotoCard>
      <details className="label-text">
        <summary><Icon name="note" />{text ? 'Text on the bag' : 'Or paste the text'}</summary>
        <p className="hint">{text ? 'Correct what was read wrong, then read it again.' : 'In Camera or Photos, press and hold the text on the bag, tap Copy All, then paste it here.'} What you've typed below stays as it is.</p>
        <PasteBox label="Text on the bag" value={text} onChange={setText} />
        <button type="button" className="button" disabled={!text.trim()} onClick={() => showLabel(text)}>Read this text</button>
        {!text && <button type="button" className="link ask-instead" onClick={() => setAsking(true)}>Or ask Claude to read a photo</button>}
      </details>
    </>
  );

  return (
    <Page title={editing ? 'Edit bag' : 'Add a bag'} back={true}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        {sharedBags > 1 && <Banner>You've bought this coffee {sharedBags} times. Changes to the coffee apply to every bag of it; roast date, weight and best before are for this bag only.</Banner>}
        {!editing && <p className="subtitle">To start, a recipe needs the roast level, the process and the roast date.</p>}
        {editing ? <details className="card"><summary><Icon name="camera" />Read the bag again</summary>{reading}</details> : <section className="card">{reading}</section>}

        <section className="card">
          <Field label="Roaster" mark={mark('roaster_name')}>
            {(p) => <input {...p} type="text" autoComplete="off" value={d.roaster_name} onChange={(e) => set('roaster_name')(e.target.value)} />}
          </Field>
          {matching.length > 0 && <div className="chip-row">{matching.slice(0, 4).map((r) => <button key={r.id} type="button" className="button small" onClick={() => set('roaster_name')(r.name)}>{r.name}</button>)}</div>}
          {theirs.length > 0 && (
            <div className="theirs">
              <h2>Their coffees</h2>
              <p className="hint">Bought one of these again? Pick it and enter only the new roast date.</p>
              <ul className="list" ref={onSight}>
                {theirs.map(({ bean, last }) => (
                  <li key={bean.id}>
                    <button type="button" onClick={() => setAgain(bean)}>
                      <CoffeePicture look={beanLook(bean)} />
                      <span className="row-main">
                        <strong>{bean.coffee_name || bean.origin_country || 'Unnamed coffee'}</strong>
                        <span>{[bean.origin_country, PROCESS[bean.process_normalised], ROAST[bean.roast_class_resolved]].filter(Boolean).join(', ')}</span>
                        {last && <span className="row-note">Last bought {dayOf(last.created_at)}</span>}
                      </span>
                      <Icon name="next" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field label="Coffee name" mark={mark('coffee_name')}>{(p) => <input {...p} type="text" autoComplete="off" value={d.coffee_name} onChange={(e) => set('coffee_name')(e.target.value)} />}</Field>
        </section>

        <section className="card">
          <Heading icon="gauge">Needed for a recipe</Heading>
          <RoastPicker look={look} value={d.roast_class} onChange={(level) => { setPrinted(null); set('roast_class')(level); }} error={problems.roast_class} mark={mark('roast_class')} hint={hint && `Your tasting notes suggest ${ROAST[hint]}.`} />
          {corrected && (
            <Banner>
              <span>{roaster!.name}'s "{ROAST[d.roast_class as RoastClass].toLowerCase()}" turned out to be {ROAST[corrected].toLowerCase()} last time.</span>
              <button type="button" className="button small" onClick={() => { setPrinted(d.roast_class as RoastClass); set('roast_class')(corrected); }}>Use {ROAST[corrected].toLowerCase()}</button>
            </Banner>
          )}
          <Tick label="I'm guessing (it's not on the bag)" checked={d.guessing} onChange={set('guessing')} />
          {((parsed && !d.roast_class) || d.guessing || beans) && !editing?.bean.beans_photo && (
            <BeansGuess roast={d.roast_class || null} onSeen={(kept, level) => {
              setBeans(kept);
              if (!level) return;
              setPrinted(null);
              setForm((f) => guessFromBeans(f, level));
              setProblems(({ roast_class: _fixed, ...rest }) => rest);
            }} />
          )}
          <ProcessPicker look={look} value={d.process} onChange={set('process')} error={problems.process} mark={mark('process')} />
          {roastDate}
        </section>

        <section className="card">
          <Heading icon="note">Optional</Heading>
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
          <summary><Icon name="more" />More details</summary>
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
          <Field label="Roaster's recipe" mark={mark('roaster_recipe')} hint={d.roaster_recipe.trim() && recipes.length === 0 ? 'The app can\'t read a recipe in this, so it stays a note.' : undefined}>
            {(p) => <textarea {...p} rows={d.roaster_recipe.includes('\n') ? 6 : 2} value={d.roaster_recipe} onChange={(e) => set('roaster_recipe')(e.target.value)} />}
          </Field>
          {recipes.length > 0 && (
            <div className="read-recipes">
              <ReadRecipes recipes={recipes} />
              <Tick label={recipes.length === 1 ? 'Start from this recipe' : 'Start from these recipes'} checked={starts} onChange={setTicked} />
            </div>
          )}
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
      <Sheet title="Ask Claude to read it" open={asking} onClose={() => setAsking(false)}>
        <AskAboutBag onAnswer={(answer) => { setAsking(false); showLabel(answer); }} />
      </Sheet>
    </Page>
  );
}

function LabelResult({ parsed, facts, needed, onPickDate }: { parsed: ParsedLabel; facts: LabelFact[]; needed: string[]; onPickDate: (iso: string) => void }) {
  const found = Object.keys(parsed.fields).length;
  // To the field a fact went to, also when that is in a closed fold.
  function goTo(field: DraftField) {
    const fold = document.getElementById(`from-${field}`)?.closest<HTMLDetailsElement>('details.card');
    if (fold) fold.open = true;
    showOnScreen(`from-${field}`);
  }
  return (
    <div id="label-result" className="label-result" tabIndex={-1}>
      <p aria-live="polite"><strong>{found === 0 ? (parsed.warnings.length > 0 ? 'Nothing filled in.' : 'Nothing recognised.') : `Read ${found} ${found === 1 ? 'detail' : 'details'}.`}</strong> {needed.length > 0 ? `A recipe still needs the ${needed.join(needed.length > 2 ? ', ' : ' and ')}.` : 'That is all a recipe needs.'}</p>
      {facts.length > 0 && (
        <ul className="read-facts">
          {facts.map((f, i) => (
            <li key={f.field} style={{ '--nth': i } as CSSProperties}>
              <button type="button" className={f.check ? 'check' : undefined} onClick={() => goTo(f.field)}><Icon name={f.icon} /><span className="visually-hidden">{f.name}: </span><span>{f.check && <strong>Check: </strong>}{f.text}</span></button>
            </li>
          ))}
        </ul>
      )}
      {parsed.dateChoice && (
        <div className="date-choice">
          <p>The label says {parsed.dateChoice.evidence}. When was it roasted?</p>
          <div className="buttons">{parsed.dateChoice.options.map((o) => <button key={o.iso} type="button" className="button" onClick={() => onPickDate(o.iso)}>{o.label}</button>)}</div>
        </div>
      )}
      {parsed.dateProblem && <Banner tone="warn">{parsed.dateProblem} Please enter it yourself.</Banner>}
      {parsed.warnings.map((w) => <Banner key={w} tone="warn">{w}</Banner>)}
      {parsed.ignored.length > 0 && (
        <details className="ignored">
          <summary>{parsed.ignored.length === 1 ? '1 word' : `${parsed.ignored.length} words`} not used</summary>
          <ul>{parsed.ignored.map((i) => <li key={i}>{i}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
