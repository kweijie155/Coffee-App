import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useData } from '../app/data';
import { holdScreenOn } from '../app/device';
import { readDraft, saveDraft } from '../app/shotDraft';
import { range } from '../app/words';
import { TIMER_TAP_GUARD_MS } from '../config';
import { pyRound } from '../engine';

const seconds = (ms: number) => pyRound(ms / 1000, 1);

const PHASE = { ready: 'Tap as you lift the lever', early: 'Before the time window', inside: 'In the time window', late: 'Past the time window' };

export function Timer() {
  const navigate = useNavigate();
  const { bags } = useData();
  const [draft, setDraft] = useState(() => readDraft(bags));
  const [skipDrip, setSkipDrip] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const lastTap = useRef(0);
  const running = draft?.lever_up_at != null;

  useEffect(holdScreenOn, []);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);

  if (!draft) return <Navigate to="/" replace />;
  const change = (changes: Partial<typeof draft>) => {
    const next = { ...draft, ...changes };
    saveDraft(next);
    setDraft(next);
  };

  // The clock compares two times instead of counting ticks, so it stays right
  // even if the phone pauses the page.
  const elapsed = draft.lever_up_at === null ? 0 : seconds(Math.max(0, now - draft.lever_up_at));
  const waitingForDrip = running && draft.first_drip_s === null && !skipDrip;
  const [low, high] = draft.time_window_s;
  const phase = !running ? 'ready' : elapsed < low ? 'early' : elapsed <= high ? 'inside' : 'late';

  function tap() {
    const t = Date.now();
    if (t - lastTap.current < TIMER_TAP_GUARD_MS) return;
    lastTap.current = t;
    setNow(t);
    if (draft!.lever_up_at === null) change({ lever_up_at: t, first_drip_s: null, time_s: null });
    else if (waitingForDrip) change({ first_drip_s: seconds(t - draft!.lever_up_at) });
    else {
      saveDraft({ ...draft!, time_s: seconds(t - draft!.lever_up_at) });
      navigate('/shots/new', { replace: true });
    }
  }
  function restart() {
    setSkipDrip(false);
    change({ lever_up_at: null, first_drip_s: null, time_s: null });
  }
  function typeInstead() {
    saveDraft({ ...draft!, lever_up_at: null, time_s: null, first_drip_s: null });
    navigate('/shots/new', { replace: true });
  }

  return (
    <main className={`timer ${phase}`}>
      <header>
        <h1 className="visually-hidden">Shot timer</h1>
        <Link to="/" className="link" onClick={() => saveDraft(null)}>Cancel</Link>
        {running && <button type="button" className="link" onClick={restart}>Start again</button>}
      </header>
      <div className="timer-face">
        <p className="timer-time figure" role="timer">{elapsed.toFixed(1)}<small>s</small></p>
        <p className="timer-phase">{PHASE[phase]}</p>
        <p>{draft.first_drip_s === null ? 'First drip not marked' : `First drip at ${draft.first_drip_s.toFixed(1)} s`}</p>
      </div>
      <dl className="stats">
        <div className="stat"><dt>Stop at</dt><dd><span className="figure">{draft.plan.yield_g} g</span><span className="stat-note">{range(draft.yield_range_g, 'g')}</span></dd></div>
        <div className="stat"><dt>Aim for</dt><dd><span className="figure">{range(draft.time_window_s, 's')}</span></dd></div>
      </dl>
      <button type="button" className="timer-button" onClick={tap}>
        {!running ? 'Lever up' : waitingForDrip ? 'First drip' : 'Lever down'}
      </button>
      <footer>
        {waitingForDrip
          ? <button type="button" className="link" onClick={() => setSkipDrip(true)}>Missed the first drip</button>
          : !running && <button type="button" className="link" onClick={typeInstead}>Type the time instead</button>}
      </footer>
    </main>
  );
}
