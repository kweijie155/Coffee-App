import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { dropBrewDraft, readBrewDraft, resetBrew, saveBrewDraft, startBrew, stopBrew, typeBrew, type BrewDraft } from '../app/brewDraft';
import { brewMoment, brewStart, brewSteps, type BrewStep } from '../app/brewSteps';
import { useData, useStored, useUndo } from '../app/data';
import { calm, holdScreenOn } from '../app/device';
import { secondsSince } from '../app/draft';
import { chime, soundReady, wakeSound } from '../app/sound';
import { clock, sentence } from '../app/words';
import { totalTimeRange } from '../engine';
import { UndoStrip } from '../ui/bits';
import { FeltButton } from '../ui/Felt';
import { Icon } from '../ui/Icon';
import { SwitchDrawing } from '../ui/SwitchDrawing';

const SOON = 3; // seconds before the next step, when the band beats for K's eyes
const POURS = 6; // seconds that the water takes to rise in the picture

// Chimes when it is time for the next step. Not for the first: K's tap was that.
// Three notes when the valve has to be turned.
function StepChime({ step }: { step: BrewStep }) {
  const last = useRef(step);
  useEffect(() => {
    if (last.current.at_s !== step.at_s) chime(step.valve === last.current.valve ? 2 : 3);
    last.current = step;
  }, [step]);
  return null;
}

// The brew, step by step. K's hands are busy with the kettle, so there
// is nothing to tap until the coffee is draining. The picture shows what the
// brewer should look like now, and the band at the bottom fills until it is time
// for the next step.
export function BrewTimer() {
  const navigate = useNavigate();
  const { bags, rules } = useData();
  const [draft, setDraft] = useState(() => readBrewDraft(bags));
  const [undo, setUndo] = useUndo();
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useStored('sound', false);
  const running = draft?.started_at != null;

  useEffect(holdScreenOn, []);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);

  if (!draft) return <Navigate to="/" replace />;
  const change = (next: BrewDraft) => {
    saveBrewDraft(next);
    setDraft(next);
    setNow(Date.now());
  };
  const toForm = (next: BrewDraft) => {
    saveBrewDraft(next);
    navigate('/brews/new', { replace: true });
  };
  function start() {
    if (sound) wakeSound();
    setUndo(null);
    change(startBrew(draft!, Date.now()));
  }
  // What the button shows is what K will hear. Start wakes the sound by itself.
  const audible = sound && (!running || soundReady());
  // K hears it at once, and so knows whether the phone is on silent.
  function switchSound() {
    if (!audible) {
      wakeSound();
      chime(2);
    }
    setSound(!audible);
  }
  function restart() {
    setUndo({ text: 'Timer reset.', run: () => change(draft!) });
    change(resetBrew(draft!));
  }

  const { plan } = draft;
  const begin = brewStart(draft.recipe_id, plan, rules);
  const target = totalTimeRange(draft.recipe_id, plan, rules)!;
  const elapsed = draft.started_at === null ? 0 : secondsSince(draft.started_at, now);
  const { step, next, next_in_s, phase, water, line, served, waited, hand } = brewMoment(brewSteps(draft.recipe_id, plan, rules), target, elapsed, calm() ? 0 : POURS);
  const say = !running ? begin.ready : phase === 'inside' ? 'Should be drained about now' : phase === 'late' ? 'Slower than this recipe usually is' : step.say;
  const stop = () => toForm(stopBrew(draft, Date.now()));
  const done = target.map(clock).join('-');

  return (
    <main className={`timer brew ${running ? phase : 'ready'}`} style={{ '--pours': `${POURS}s` } as CSSProperties}>
      {running && sound && <StepChime step={step} />}
      <header>
        <h1 className="visually-hidden">Brew timer</h1>
        <Link to="/" className="link" onClick={() => (running ? dropBrewDraft(draft) : saveBrewDraft(null))}>Cancel</Link>
        <button type="button" className="icon-button" aria-label="Chime at each step" aria-pressed={audible} onClick={switchSound}><Icon name={audible ? 'sound' : 'mute'} /></button>
        {running
          ? <button type="button" className="link" onClick={restart}>Start again</button>
          : <button type="button" className="link" onClick={() => toForm(typeBrew(draft, Date.now()))}>Type the time</button>}
      </header>
      <div className="timer-face">
        <p className="timer-time figure" role="timer">{clock(elapsed)}</p>
        <div aria-live="polite"><p key={say} className="timer-phase">{sentence(say)}</p></div>
        {!running && <p className="brew-check">{begin.check && sentence(begin.check)}</p>}
      </div>
      <div className="brewer">
        <SwitchDrawing {...(running ? { coffee: true, water, served, lines: step.g ? [{ g: step.g, water: line }] : [], hand } : begin.brewer)} open={step.valve === 'open'} pour={running && step.g && elapsed - step.at_s < POURS ? step.at_s : null} />
        <p className="valve">Valve {step.valve}</p>
      </div>
      <div className="timer-second">
        {running && (phase === 'steep'
          ? <button type="button" className="link" onClick={stop}>Already done? Stop the timer</button>
          : <p>Should be drained at <strong className="figure">{done}</strong></p>)}
        {!running && (undo
          ? <UndoStrip undo={undo} onDone={() => setUndo(null)} />
          : <p><span>Kettle <strong className="figure">{plan.water_temp_c} °C</strong></span> <span>Done at <strong className="figure">{done}</strong></span></p>)}
      </div>
      {!running && <FeltButton className="timer-button" data-grows onClick={start}><Icon name={begin.brewer.coffee ? 'kettle' : 'bean'} />{begin.button}</FeltButton>}
      {running && next && (
        <div className={next_in_s! <= SOON ? 'brew-next soon' : 'brew-next'}>
          <i style={{ transform: `scaleX(${waited})` }} />
          <p>Next in <strong className="figure">{clock(next_in_s!)}</strong></p>
          <p>{sentence(next.say)}</p>
        </div>
      )}
      {running && !next && <FeltButton className="timer-button" onClick={stop}><Icon name="drop" />Drained<small>Tap when it stops dripping</small></FeltButton>}
    </main>
  );
}
