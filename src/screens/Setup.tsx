import { useEffect, useState, type CSSProperties } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useData, type Data } from '../app/data';
import { isInstalled, isPhone } from '../app/device';
import { activeAnchor, anchorCandidate } from '../app/learning';
import { isAbove, readNumber } from '../app/numbers';
import { scrollToTop } from '../app/scroll';
import { doneAfter, SETUP_STEPS, setupLeft } from '../app/setup';
import { FEED, range } from '../app/words';
import { defaultRules, type FeedMethod } from '../engine';
import { changeSettings } from '../storage/db';
import type { Settings, SetupStep, TasteCalibration } from '../storage/types';
import { AnchorCard } from '../ui/AnchorCard';
import { BasketSize } from '../ui/BasketSize';
import { BeanMark } from '../ui/BeanMark';
import { Choice, Fact, NumberField, Page } from '../ui/bits';
import { LoneBean } from '../ui/CoffeePicture';
import { Cups, CupsResult } from '../ui/Cups';
import { RoomTemp } from '../ui/RoomTemp';
import { StepScene } from '../ui/Scenes';
import { BackupSection } from './BackupSection';

const TITLES: Record<SetupStep, string> = { gear: 'Your gear', basket: 'Your basket', storage: 'Your beans', taste: 'Your taste' };

// The first-run questions (SPEC section 7). Every answer is saved as it is
// given, so closing the app half way loses nothing.
export function Setup() {
  const data = useData();
  const { settings } = data;
  const left = setupLeft(settings);
  const [started, setStarted] = useState(settings.setup_done.length > 0);
  const [again, setAgain] = useState<SetupStep | null>(null); // a step K went back to
  const [cups, setCups] = useState<TasteCalibration | null>(null);
  const [way, setWay] = useState<'on' | 'back'>('on');
  const step = again ?? (cups ? 'taste' : left[0]);
  useEffect(scrollToTop, [step, started]);

  if (!step) return <Finish data={data} />;
  if (!started) return <Welcome left={left} onStart={() => setStarted(true)} />;

  async function finish(done: SetupStep, answers: Partial<Settings> = {}) {
    // K is describing the gear here, not changing it, so nothing is logged.
    await changeSettings({ ...answers, setup_done: doneAfter(settings, done) }, { log: false });
    setAgain(null);
    setCups(null);
    setWay('on');
  }
  const index = SETUP_STEPS.indexOf(step);
  return (
    <Page title={TITLES[step]} className="no-tabs" back={index > 0 && !cups ? () => { setWay('back'); setAgain(SETUP_STEPS[index - 1]); } : undefined} action={<span className="step-count">{index + 1} of {SETUP_STEPS.length}</span>}>
      <Progress done={(index + 1) / SETUP_STEPS.length} />
      <div key={step} className={`setup-step ${way}`}>
        {step !== 'taste' && <StepScene step={step} temp={settings.storage_temp_c} />}
        {step === 'gear' && <Gear settings={settings} onDone={(answers) => void finish('gear', answers)} />}
        {step === 'basket' && (
          <section className="card">
            <p>The size of your basket decides how much coffee to use. Rocket doesn't publish it, so check yours.</p>
            <BasketSize stamped={settings.basket_rated_g} puckScreen={settings.puck_screen} onSave={(size) => void finish('basket', size)} />
          </section>
        )}
        {step === 'storage' && (
          <>
            <section className="card">
              <h2>Where do you keep them?</h2>
              <RoomTemp value={settings.storage_temp_c} />
            </section>
            <div className="action-bar"><button type="button" className="button primary" onClick={() => void finish('storage')}>Continue</button></div>
          </>
        )}
        {step === 'taste' && (cups ? (
          <section className="card">
            <CupsResult result={cups} />
            <button type="button" className="button primary" onClick={() => void finish('taste', { taste_calibration: cups })}>Continue</button>
          </section>
        ) : (
          <>
            <section className="card"><Cups onDone={setCups} /></section>
            <button type="button" className="link" onClick={() => void finish('taste')}>Skip for now. It's in Settings when you have lemon, tonic water and tea.</button>
          </>
        ))}
      </div>
    </Page>
  );
}

// How far K is: a bean that rolls along to the next question. The words "2 of 4" say
// it too, so VoiceOver skips it.
const Progress = ({ done }: { done: number }) => <div className="progress" style={{ '--done': done } as CSSProperties} aria-hidden="true"><i /><span><LoneBean roast="medium" round={false} /></span></div>;

function Welcome({ left, onStart }: { left: SetupStep[]; onStart: () => void }) {
  // A Safari tab and the Home Screen app keep separate data, so K should install
  // before entering anything.
  const install = isPhone() && !isInstalled();
  return (
    <Page title="Set up your coffee app" className="no-tabs">
      <div className="welcome-mark"><BeanMark joins /></div>
      {install && (
        <section className="card">
          <h2>First, add it to your Home Screen</h2>
          <ol className="guide-list">
            <li>In Safari, tap Share.</li>
            <li>Tap Add to Home Screen, then Add.</li>
            <li>Close this tab and open the app from your Home Screen.</li>
          </ol>
          <p className="hint">Do this before you enter anything. The Home Screen app keeps its own data, and Safari can clear a tab's data after a week without use.</p>
        </section>
      )}
      <section className="card">
        <h2>{left.length === 1 ? 'One short question' : `${left.length} short questions`}</h2>
        <p>They're about your gear and your taste, and they decide where your recipes start. After that, the app learns from the shots you log.</p>
        {left.includes('taste') && <p className="hint">The last one is an optional taste check with cups you make yourself, about {defaultRules.tasting.reference_cups.minutes} minutes. You can skip it and do it later in Settings.</p>}
        <button type="button" className={install ? 'button' : 'button primary'} onClick={onStart}>{install ? 'Continue in Safari anyway' : 'Start'}</button>
      </section>
      <BackupSection restoreOnly />
    </Page>
  );
}

function Gear({ settings, onDone }: { settings: Settings; onDone: (answers: Partial<Settings>) => void }) {
  const { rpm } = defaultRules.gear.grinder;
  const [feed_method, setFeed] = useState<FeedMethod>(settings.feed_method);
  const [text, setText] = useState(settings.espresso_rpm === null ? '' : String(settings.espresso_rpm));
  const [screen, setScreen] = useState<'yes' | 'no' | null>(settings.setup_done.includes('gear') || settings.puck_screen ? (settings.puck_screen ? 'yes' : 'no') : null);
  const [problems, setProblems] = useState<{ rpm?: string; screen?: string }>({});

  function save() {
    const n = readNumber(text);
    const p: typeof problems = {};
    if (!isAbove(n, 0) || n < rpm.min || n > rpm.max) p.rpm = `Enter a number from ${rpm.min} to ${rpm.max}.`;
    if (screen === null) p.screen = 'Pick yes or no.';
    setProblems(p);
    if (Object.keys(p).length === 0) onDone({ feed_method, espresso_rpm: n, puck_screen: screen === 'yes' });
  }
  return (
    <>
      <section className="card">
        <p>These recipes are for this gear:</p>
        <dl className="facts">
          <Fact icon="machine" name="Machine">Rocket Appartamento TCA</Fact>
          <Fact icon="grinder" name="Grinder">Timemore Sculptor 064S</Fact>
          <Fact icon="filter" name="Filter">{defaultRules.gear.filter_brewer.name}, glass, with Hario V60 tabbed papers</Fact>
        </dl>
      </section>
      <section className="card">
        <Choice label="How do you feed the beans for espresso?" options={Object.entries(FEED).map(([value, label]) => ({ value: value as FeedMethod, label }))} value={feed_method} onChange={setFeed} />
        <NumberField label="Grinder RPM for espresso" unit="RPM" value={text} onChange={(v) => { setText(v); setProblems(({ rpm: _fixed, ...rest }) => rest); }} error={problems.rpm} hint={`${range([rpm.min, rpm.max], 'RPM')}. Use what you use now, and keep it the same from shot to shot.`} />
        <Choice label="Do you use a puck screen?" options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} value={screen} onChange={(v) => { setScreen(v); setProblems(({ screen: _fixed, ...rest }) => rest); }} error={problems.screen} />
      </section>
      <div className="action-bar"><button type="button" className="button primary" onClick={save}>Continue</button></div>
    </>
  );
}

// Shots from before calibration existed may already hold a balanced one.
function Finish({ data }: { data: Data }) {
  const navigate = useNavigate();
  const { feed_method } = data.settings;
  const shot = activeAnchor(data.log, feed_method) ? null : anchorCandidate(data.log, feed_method);
  if (!shot) return <Navigate to={data.bags.length ? '/' : '/bags/new'} replace />;
  return (
    <Page title="One of your shots can help" className="no-tabs">
      <AnchorCard shot={shot} data={data}><button type="button" className="button" onClick={() => navigate('/', { replace: true })}>Not now</button></AnchorCard>
    </Page>
  );
}
