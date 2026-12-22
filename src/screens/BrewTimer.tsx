import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { dropBrewDraft, readBrewDraft, resetBrew, saveBrewDraft, startBrew, stopBrew, type BrewDraft } from '../app/brewDraft';
import { brewMoment, brewSteps } from '../app/brewSteps';
import { useData, useUndo } from '../app/data';
import { holdScreenOn } from '../app/device';
import { secondsSince } from '../app/draft';
import { clock } from '../app/words';
import { defaultRules, totalTimeRange } from '../engine';
import { UndoStrip } from '../ui/bits';

// The Switch recipe, step by step. K's hands are busy with the kettle, so there
// is nothing to tap until the coffee is draining. The screen fills like the
// brewer does, and empties once the valve is open.
export function BrewTimer() {
  const navigate = useNavigate();
  const { bags } = useData();
  const [draft, setDraft] = useState(() => readBrewDraft(bags));
  const [undo, setUndo] = useUndo();
  const [now, setNow] = useState(() => Date.now());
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
    setUndo(null);
    change(startBrew(draft!, Date.now()));
  }
  function restart() {
    setUndo({ text: 'Timer reset.', run: () => change(draft!) });
    change(resetBrew(draft!));
  }

  const { plan } = draft;
  const recipe = defaultRules.fil.recipes.find((r) => r.id === draft.recipe_id)!;
  const target = totalTimeRange(draft.recipe_id)!;
  const elapsed = draft.started_at === null ? 0 : secondsSince(draft.started_at, now);
  const { step, next, next_in_s, phase, level } = brewMoment(brewSteps(draft.recipe_id), target, elapsed);
  const say = !running ? 'Tap as you start to pour' : phase === 'inside' ? 'Should be drained about now' : phase === 'late' ? 'Slower than this recipe usually is' : step.say;
  const stop = () => toForm(stopBrew(draft, Date.now()));

  return (
    <main className={`timer brew ${running ? phase : 'ready'}`}>
      <div className="timer-level" aria-hidden="true" style={{ transform: `translateY(${100 - level * 100}%)` }} />
      <header>
        <h1 className="visually-hidden">Brew timer</h1>
        <Link to="/" className="link" onClick={() => (running ? dropBrewDraft(draft) : saveBrewDraft(null))}>Cancel</Link>
        {running && <button type="button" className="link" onClick={restart}>Start again</button>}
      </header>
      <div className="timer-face">
        <p className="timer-time figure" role="timer">{clock(elapsed)}</p>
        <div aria-live="polite"><p key={say} className="timer-phase">{say}</p></div>
        {running ? <p className="valve">Valve {step.valve}</p> : <p className="brew-prepare">{recipe.prepare?.text}</p>}
      </div>
      <dl className="stats">
        <div className="stat"><dt>Water</dt><dd><span className="figure">{plan.water_g} g</span></dd></div>
        <div className="stat"><dt>Kettle</dt><dd><span className="figure">{plan.water_temp_c} °C</span></dd></div>
        <div className="stat"><dt>Done at</dt><dd><span className="figure">{target.map(clock).join('-')}</span></dd></div>
      </dl>
      <div className="timer-second">
        {undo ? <UndoStrip undo={undo} onDone={() => setUndo(null)} />
          : !running ? <button type="button" className="link" onClick={() => toForm(resetBrew(draft))}>Type the time instead</button>
            : phase === 'steep' && <button type="button" className="link" onClick={stop}>Already done? Stop the timer</button>}
      </div>
      {!running && <button type="button" className="timer-button" onClick={start}>Start pouring</button>}
      {running && next && <div className="brew-next"><p>Next, in <strong className="figure">{clock(next_in_s!)}</strong></p><p>{next.say}</p></div>}
      {running && !next && <button type="button" className="timer-button" onClick={stop}>Drained<small>Tap when it stops dripping</small></button>}
    </main>
  );
}
