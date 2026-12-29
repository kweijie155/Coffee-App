import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { beanLook } from '../app/beanLook';
import { dropBrewDraft, readBrewDraft, resetBrew, saveBrewDraft, startBrew, stopBrew, typeBrew, type BrewDraft } from '../app/brewDraft';
import { brewMoment, brewStart, brewSteps, type BrewStep } from '../app/brewSteps';
import { useData, useStored, useUndo } from '../app/data';
import { calm, holdScreenOn } from '../app/device';
import { secondsSince } from '../app/draft';
import { chime, soundReady, wakeSound } from '../app/sound';
import { clock, sentence } from '../app/words';
import { totalTimeRange, type Rules } from '../engine';
import { UndoStrip } from '../ui/bits';
import { FeltButton } from '../ui/Felt';
import { flood } from '../ui/flood';
import { haunt, leave } from '../ui/ghost';
import { Icon } from '../ui/Icon';
import { middleOf, throwBeans } from '../ui/scatter';
import { SwitchDrawing } from '../ui/SwitchDrawing';

const SOON = 3; // seconds before the next step, when the band beats for K's eyes
const POURS = 6; // seconds that the water takes to rise in the picture
const ADDS = 4; // and that the coffee takes to sink, when it goes in last

function momentAt({ recipe_id, plan, started_at }: BrewDraft, now: number, rules: Rules) {
  const elapsed = started_at === null ? 0 : secondsSince(started_at, now);
  return { elapsed, ...brewMoment(brewSteps(recipe_id, plan, rules), totalTimeRange(recipe_id, plan, rules)!, elapsed, calm() ? 0 : POURS) };
}
type Moment = ReturnType<typeof momentAt>;
const colours = ({ phase }: Moment) => (phase === 'inside' || phase === 'late' ? phase : 'brown');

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

// What K does now. When a step starts, its words rise from the band at the bottom, where
// they stood as the next one. from: that place.
function Say({ text, from }: { text: string; from: RefObject<DOMRect | null> }) {
  const words = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    if (!start || calm()) return;
    const place = words.current!.getBoundingClientRect();
    const by = start.top + start.height / 2 - place.top - place.height / 2;
    words.current!.animate([{ opacity: 1, translate: `0 ${by}px`, scale: 0.6 }, { opacity: 1, translate: '0 0', scale: 1 }], { duration: 480, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  }, [text]);
  return <p key={text} ref={words} className="timer-phase">{sentence(text)}</p>;
}

// The brew, step by step. K's hands are busy with the kettle, so there
// is nothing to tap until the coffee is draining. The picture shows what the
// brewer should look like now, and the band at the bottom fills until it is time
// for the next step.
export function BrewTimer() {
  const navigate = useNavigate();
  const { bags, beans, rules } = useData();
  const [draft, setDraft] = useState(() => readBrewDraft(bags));
  const [undo, setUndo] = useUndo();
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useStored('sound', false);
  const running = draft?.started_at != null;
  const [arrives, setArrives] = useState(!running); // the brewer is put together
  const screen = useRef<HTMLElement>(null);
  const time = useRef<HTMLParagraphElement>(null);
  const upNext = useRef<HTMLParagraphElement>(null);
  const from = useRef<DOMRect>(null);
  const cheer = useRef<() => void>(null); // for a brew that ran through in time. Beans, once the next screen is there
  useEffect(() => () => cheer.current?.(), []);

  useEffect(holdScreenOn, []);
  const tick = useEffectEvent(() => {
    const t = Date.now();
    if (draft) {
      const [was, is] = [now, t].map((at) => momentAt(draft, at, rules));
      if (colours(is) !== colours(was)) flood(screen.current!, middleOf(time.current!));
      else if (is.step.at_s !== was.step.at_s && upNext.current) {
        from.current = upNext.current.getBoundingClientRect();
        const old = leave(screen.current!.querySelector<HTMLElement>('.timer-phase')!, 'words-away');
        if (old) haunt(document.body, old);
      }
    }
    setNow(t);
  });
  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [running]);

  if (!draft) return <Navigate to="/" replace />;
  const change = (next: BrewDraft) => {
    saveBrewDraft(next);
    setDraft(next);
    setNow(Date.now());
  };
  const toForm = (next: BrewDraft) => {
    const bean = beans.get(bags.find((b) => b.id === next.bag_id)?.bean_id ?? '');
    if (running && phase === 'inside' && bean) {
      const middle = middleOf(time.current!);
      cheer.current = () => throwBeans(middle, { ...beanLook(bean), big: true });
    }
    saveBrewDraft(next);
    navigate('/brews/new', { replace: true });
  };
  // The new colours spread from under K's finger.
  function start(button: Element) {
    if (sound) wakeSound();
    flood(screen.current!, middleOf(button));
    setArrives(false);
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
  function restart(button: Element) {
    flood(screen.current!, middleOf(button));
    setUndo({ text: 'Timer reset.', run: () => change(draft!) });
    change(resetBrew(draft!));
  }

  const { plan } = draft;
  const begin = brewStart(draft.recipe_id, plan, rules);
  const target = totalTimeRange(draft.recipe_id, plan, rules)!;
  const { elapsed, step, next, next_in_s, phase, water, line, served, wet, blooms, waited, hand } = momentAt(draft, now, rules);
  const say = !running ? begin.ready : phase === 'inside' ? 'Should be drained about now' : phase === 'late' ? 'Slower than this recipe usually is' : step.say;
  const stop = () => toForm(stopBrew(draft, Date.now()));
  const done = target.map(clock).join('-');

  return (
    <main ref={screen} className={`timer brew ${running ? phase : 'ready'}`} style={{ '--pours': `${POURS}s` } as CSSProperties}>
      {running && sound && <StepChime step={step} />}
      <header>
        <h1 className="visually-hidden">Brew timer</h1>
        <Link to="/" className="link" onClick={() => (running ? dropBrewDraft(draft) : saveBrewDraft(null))}>Cancel</Link>
        <button type="button" className="icon-button" aria-label="Chime at each step" aria-pressed={audible} onClick={switchSound}><Icon name={audible ? 'sound' : 'mute'} /></button>
        {running
          ? <button type="button" className="link" onClick={(e) => restart(e.currentTarget)}>Start again</button>
          : <button type="button" className="link" onClick={() => toForm(typeBrew(draft, Date.now()))}>Type the time</button>}
      </header>
      <div className="timer-face">
        <p ref={time} className="timer-time figure" role="timer">{clock(elapsed)}</p>
        <div aria-live="polite"><Say text={say} from={from} /></div>
        {!running && <p className="brew-check">{begin.check && sentence(begin.check)}</p>}
      </div>
      <div className="brewer">
        <SwitchDrawing
          {...(running
            ? { coffee: true, water, served, wet, blooms, hand, lines: step.g ? [{ g: step.g, water: line }] : [], adds: !begin.brewer.coffee && elapsed < ADDS }
            : { ...begin.brewer, arrives })}
          open={step.valve === 'open'}
          pour={running && step.g && elapsed - step.at_s < POURS ? step.at_s : null}
        />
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
      {!running && <FeltButton className="timer-button" data-grows onClick={(e) => start(e.currentTarget)}><Icon name={begin.brewer.coffee ? 'kettle' : 'bean'} />{begin.button}</FeltButton>}
      {running && next && (
        <div className={next_in_s! <= SOON ? 'brew-next soon' : 'brew-next'}>
          <i style={{ transform: `scaleX(${waited})` }} />
          {step.at_s > 0 && <i key={step.at_s} className="was" />}
          <p>Next in <strong className="figure">{clock(next_in_s!)}</strong></p>
          <p key={next.say} ref={upNext}>{sentence(next.say)}</p>
        </div>
      )}
      {running && !next && <FeltButton className="timer-button" onClick={stop}><Icon name="drop" />Drained<small>Tap when it stops dripping</small></FeltButton>}
    </main>
  );
}
