import { useRef, useState, type MouseEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { deleteBag } from '../app/actions';
import { beanLook } from '../app/beanLook';
import { isUnsavedBrew, readBrewDraft } from '../app/brewDraft';
import { collection, isShot, type Coffee as OneCoffee, type Line } from '../app/collection';
import { useData, useNow, useUndo, type Data } from '../app/data';
import { nameStyle } from '../app/fit';
import { setPhoto, usePhoto } from '../app/photo';
import { putBack, putOnCounter, usePicks } from '../app/picks';
import { placeOf } from '../app/places';
import { shareEntry } from '../app/share';
import { isUnsaved, readDraft } from '../app/shotDraft';
import { toneOf, toneStyle } from '../app/tone';
import { bagNames, dayCount, daysAgo, KIND, PROCESS, range, ROAST } from '../app/words';
import { dayOf, daysBetween, localDate, longDate, shortDate } from '../lib/dates';
import { frozenDays, moveBag } from '../storage/bags';
import { db } from '../storage/db';
import { removePhoto, savePhoto } from '../storage/photos';
import type { Bag, Bean } from '../storage/types';
import { BeansDish } from '../ui/BeansDish';
import { BeansSheet } from '../ui/BeansSheet';
import { Banner, Choice, Fact, Heading, Page, Technical, UndoStrip } from '../ui/bits';
import { Flavours } from '../ui/Flavours';
import { FreshCurve } from '../ui/Freshness';
import { useGlide } from '../ui/glide';
import { Icon } from '../ui/Icon';
import { Trail } from '../ui/LogList';
import { ChoosePhoto, TakePhoto } from '../ui/PickPhoto';
import { RecipeRow } from '../ui/RecipeRow';
import { grindUp, middleOf, throwBeans } from '../ui/scatter';
import { onSight } from '../ui/seen';
import { Sheet } from '../ui/Sheet';
import { tearOff, Ticket } from '../ui/Ticket';
import { WhatsLeft } from '../ui/WhatsLeft';
import { Window } from '../ui/Window';

// Everything about one coffee: its bag, opened, then what K pulled and brewed from it,
// the bags K bought, the recipes, and what the label says. Any of its bags leads here.
export function Coffee() {
  const { id } = useParams();
  const data = useData();
  const now = useNow(60_000);
  const beanId = data.bags.find((b) => b.id === id)?.bean_id;
  const coffee = collection(data, now).find((c) => c.bean.id === beanId);
  const { lost } = (useLocation().state ?? {}) as { lost?: string }; // from the form, which couldn't keep the photo
  if (coffee) return <Opened key={beanId} data={data} coffee={coffee} now={now} lost={lost} />;
  return lost ? null : <Navigate to="/bags" replace />; // a bag saved this moment is here in the next
}

const AGAIN: { value: 'yes' | 'no' | 'unsure'; label: string }[] = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }, { value: 'unsure', label: 'Not sure' }];

function Opened({ data, coffee: { bean, roaster, bag, bags, state, entries, lines, fresh, left }, now, lost }: { data: Data; coffee: OneCoffee; now: Date; lost?: string }) {
  const navigate = useNavigate();
  const { id } = useParams(); // any bag of this coffee
  const { pick } = usePicks(bag.id);
  const [large, setLarge] = useState(false); // the photo of the bag
  const [beansOpen, setBeansOpen] = useState(false); // and the one of the beans
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(lost ? new Error(lost) : null); // a photo that couldn't be kept
  const [undo, setUndo] = useUndo();
  // A bag that is finished or frozen changes the page above the button K taps, too.
  const glide = useGlide('.coffee-page > *, .ticket, .coffee-page .choice', bags.map((b) => b.status).join());
  const names = bagNames(bean, roaster ? [roaster] : []);
  const buyAgain = (answer: boolean | undefined) => void db.beans.update(bean.id, { buy_again: answer });
  function heart({ currentTarget }: MouseEvent) {
    buyAgain(bean.buy_again ? undefined : true);
    if (!bean.buy_again) throwBeans(middleOf(currentTarget.querySelector('.icon')!), beanLook(bean));
  }
  const both = (['espresso', 'filter'] as const).map((kind): Line => lines.find((l) => l.kind === kind) ?? { kind, entry: null, dialed: false, since: null });

  async function take(file: File) {
    setLarge(false);
    setBusy(true);
    setFailed(null);
    await setPhoto(bean.id, file).catch(setFailed);
    setBusy(false);
  }
  async function remove() {
    setLarge(false);
    const removed = await removePhoto(bean.id);
    if (removed) setUndo({ text: 'Photo removed', run: () => void savePhoto(bean.id, removed, new Date()) });
  }
  // Only a bag that nothing was made with can go. A shot K hasn't saved yet counts too.
  const [pulled, brewed] = [readDraft(data.bags), readBrewDraft(data.bags)];
  const inUse = [isUnsaved(pulled) && pulled.bag_id, isUnsavedBrew(brewed) && brewed.bag_id, ...entries.map((e) => e.bag_id)];
  async function drop(b: Bag, card: HTMLElement) {
    const other = bags.find((o) => o !== b);
    if (!window.confirm(`Delete ${other ? `the bag of ${shortDate(b.roast_date)}` : names.coffee}? This can't be undone.`)) return;
    grindUp(card);
    if (other && b.id === id) navigate(`/bags/${other.id}`, { replace: true });
    glide();
    await deleteBag(b);
    if (!other) navigate('/bags', { replace: true });
  }
  const open = state !== 'finished';
  const tone = toneStyle(toneOf(bean));

  return (
    <Page back={true} className="coffee-page" action={(
      <button type="button" className="button small heart" aria-pressed={bean.buy_again === true} onClick={heart}><Icon name="heart" />Buy again</button>
    )}>
      <section className="bag-card open toned" data-card={bean.id} style={{ ...tone, ...nameStyle(names.coffee) }}>
        <i className="foil" />
        <div className="around">
          <div className="pictures">
            <PhotoWindow bean={bean} frozen={state === 'frozen'} fly={`bag:${bag.id}`} onOpen={() => setLarge(true)} />
            {bean.beans_photo && <button type="button" className="beans-window" aria-label="Your photo of the beans" onClick={() => setBeansOpen(true)}><BeansDish bean={bean} /></button>}
          </div>
          <h1>{names.coffee}</h1>
          {names.roaster && <p>{names.roaster}</p>}
          <p>{ROAST[bean.roast_class_resolved]}, {PROCESS[bean.process_normalised].toLowerCase()}{bean.decaf && ', decaf'}</p>
          {bean.tasting_notes && <Flavours notes={bean.tasting_notes} />}
        </div>
        {open && <FreshCurve of={fresh} />}
      </section>
      <PhotoSheet bean={bean} open={large} busy={busy} onClose={() => setLarge(false)} onPick={([file]) => void take(file)} onRemove={() => void remove()} />
      <BeansSheet key={bean.id} bean={bean} bag={bag} data={data} open={beansOpen} onClose={() => setBeansOpen(false)} onRemoved={setUndo} />

      {failed && <Banner tone="warn"><strong>That photo couldn't be kept.</strong><span>Try it again, or pick another one.</span><Technical error={failed} /></Banner>}
      {!open && <button type="button" className="button primary wide" onClick={() => navigate('/bags/new', { state: { again: bean.id } })}>New bag of this coffee</button>}

      <section className="tickets" aria-label="Espresso and filter" ref={onSight}>
        {both.filter((line) => open || line.entry).map((line) => (
          <Ticket key={line.kind} line={line} tone={tone} share={(e) => shareEntry(e, { bean, roasters: data.roasters })}>
            {open && <button type="button" onClick={(e) => { tearOff(e.currentTarget); if (line.dialed) putBack(line.entry!, bag, data); else putOnCounter(bag.id, line.kind); navigate('/'); }}>{line.dialed ? 'Use again' : 'Dial in'}<Icon name="next" /></button>}
          </Ticket>
        ))}
      </section>

      {open && <WhatsLeft key={bag.id} bean={bean} bag={bag} left={left} />}

      {bags.map((b) => ([['Shots', entries.filter(isShot)], ['Brews', entries.filter((e) => !isShot(e))]] as const).map(([name, all]) => {
        const mine = all.filter((e) => e.bag_id === b.id);
        return mine.length > 0 && (
          <section key={b.id + name}>
            <h2>{name}{b !== bag && ` from the bag of ${shortDate(b.roast_date)}`}</h2>
            <Trail entries={mine} day={(e) => dayOf(e.timestamp)} />
          </section>
        );
      }))}

      <section className="card">
        <Heading icon="bags">{bags.length > 1 ? 'Your bags' : 'This bag'}</Heading>
        {bags.map((b) => <OneBag key={b.id} bag={b} first={b === bag} now={now} onMove={glide} onDelete={inUse.includes(b.id) ? undefined : (card) => void drop(b, card)} />)}
        {!open && <Choice label="Would you buy it again?" options={AGAIN} value={bean.buy_again === undefined ? 'unsure' : bean.buy_again ? 'yes' : 'no'} onChange={(answer) => buyAgain({ yes: true, no: false, unsure: undefined }[answer])} />}
      </section>
      <section className="card">
        <Heading icon="book">Recipes</Heading>
        <div className="recipe-rows">
          {(['espresso', 'filter'] as const).map((kind) => <RecipeRow key={kind} to={`/bags/${bag.id}/recipes`} bean={bean} kind={kind} icon={kind} title={KIND[kind]} own="The app's own" onOpen={() => pick({ mode: kind })} />)}
        </div>
      </section>
      <About bean={bean} bagId={bag.id} />
      {undo && <div className="action-bar"><UndoStrip undo={undo} onDone={() => setUndo(null)} /></div>}
    </Page>
  );
}

// One bag K bought, and what to do with it. onMove: called just before it moves on.
function OneBag({ bag, first, now, onMove, onDelete }: { bag: Bag; first: boolean; now: Date; onMove: (still: Element) => void; onDelete?: (card: HTMLElement) => void }) {
  const buttons = useRef<HTMLDivElement>(null);
  const today = localDate(now);
  const frozen = frozenDays(bag, today);
  const open = bag.status !== 'finished';
  function move(to: Bag['status']) {
    onMove(buttons.current!);
    void db.bags.put(moveBag(bag, to, today));
  }
  return (
    <div className="one-bag">
      <dl className="facts">
        <Fact icon="calendar" name="Roasted">{longDate(bag.roast_date)}{open && `, ${daysAgo(daysBetween(bag.roast_date, today))}`}</Fact>
        {frozen > 0 && <Fact icon="snow" name="In the freezer">{dayCount(frozen)}, not counted in its age</Fact>}
        {bag.open_date && first && <Fact icon="calendar" name="Opened">{longDate(bag.open_date)}</Fact>}
        {bag.finished_date && <Fact icon="flag" name="Finished">{longDate(bag.finished_date)}</Fact>}
        {bag.net_weight_g !== null && <Fact icon="scale" name="Weight">{bag.net_weight_g} g</Fact>}
        {bag.best_before && <Fact icon="clock" name="Best before">{bag.best_before}</Fact>}
      </dl>
      <div ref={buttons} className="buttons">
        {bag.status !== 'active' && <button type="button" className="button small" onClick={() => move('active')}>{bag.status === 'frozen' ? 'Take out of the freezer' : 'Open again'}</button>}
        {bag.status === 'active' && <button type="button" className="button small" onClick={() => move('frozen')}>Move to the freezer</button>}
        {open && <button type="button" className="button small" onClick={() => move('finished')}>Finish bag</button>}
        {onDelete && <button type="button" className="button small danger" onClick={(e) => onDelete(e.currentTarget.closest<HTMLElement>('.one-bag')!)}>Delete</button>}
      </div>
    </div>
  );
}

// The window, with K's photo behind it.
function PhotoWindow({ bean, frozen, fly, onOpen }: { bean: Bean; frozen: boolean; fly: string; onOpen: () => void }) {
  const { src } = usePhoto(bean);
  return (
    <button type="button" className="photo-window" aria-label={src ? 'Your photo of the bag' : 'Add a photo of the bag'} onClick={onOpen}>
      <Window bean={bean} size="l" frozen={frozen} fly={fly}><span className="take"><Icon name="camera" />{!src && <span>Add photo</span>}</span></Window>
    </button>
  );
}

// Not inside the bag, or its text would have the colour of the text on the bag.
function PhotoSheet({ bean, open, busy, onClose, onPick, onRemove }: { bean: Bean; open: boolean; busy: boolean; onClose: () => void; onPick: (files: File[]) => void; onRemove: () => void }) {
  const { src } = usePhoto(bean);
  return (
    <Sheet title="Photo of the bag" open={open} onClose={onClose}>
      {src && <img className="photo-large" src={src} alt="Your photo of the bag" />}
      <div className="buttons">
        <TakePhoto className={src ? 'button' : 'button primary'} busy={busy} onPick={onPick} />
        <ChoosePhoto busy={busy} onPick={onPick} />
        {src && <button type="button" className="button" onClick={onRemove}><Icon name="remove" />Remove</button>}
      </div>
    </Sheet>
  );
}

const About = ({ bean, bagId }: { bean: Bean; bagId: string }) => {
  const alt = bean.altitude_masl;
  return (
    <section className="card">
      <div className="section-head"><Heading icon="bean">About the coffee</Heading><Link className="link" to={`/bags/${bagId}/edit`}>Edit</Link></div>
      <dl className="facts">
        <Fact icon="flame" name="Roast level">{ROAST[bean.roast_class_resolved]}</Fact>
        <Fact icon="drop" name="Process">{PROCESS[bean.process_normalised]}</Fact>
        {bean.origin_country && <Fact icon="globe" name="Origin">{placeOf(bean.origin_country) ? <Link to={`/bags/places?at=${encodeURIComponent(bean.origin_country)}`}>{bean.origin_country}</Link> : bean.origin_country}</Fact>}
        {bean.region && <Fact icon="pin" name="Region">{bean.region}</Fact>}
        {bean.producer_or_farm && <Fact icon="person" name="Producer">{bean.producer_or_farm}</Fact>}
        {bean.variety && <Fact icon="sprout" name="Variety">{bean.variety}</Fact>}
        {alt.min !== null && <Fact icon="mountain" name="Altitude">{alt.max !== null && alt.max !== alt.min ? range([alt.min, alt.max], 'masl') : `${alt.min} masl`}{alt.defaulted_from_origin && ' (typical for this origin)'}</Fact>}
        <Fact icon="bean" name="Species">{bean.species.map((s) => s[0].toUpperCase() + s.slice(1)).join(', ')}</Fact>
        {bean.decaf && <Fact icon="moon" name="Decaf">Yes</Fact>}
        {bean.tasting_notes && <Fact icon="spoon" name="Tasting notes">{bean.tasting_notes}</Fact>}
        {bean.roaster_recipe && <Fact icon="book" name="Roaster's recipe">{bean.roaster_recipe}</Fact>}
        {bean.notes && <Fact icon="note" name="Notes">{bean.notes}</Fact>}
      </dl>
    </section>
  );
};
