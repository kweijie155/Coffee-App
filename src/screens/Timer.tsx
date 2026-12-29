import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useData, useStored, useUndo } from '../app/data';
import { holdScreenOn } from '../app/device';
import { secondsSince } from '../app/draft';
import { usePump } from '../app/listen';
import { dropDraft, hearPump, markDrip, readDraft, resetTimer, saveDraft, startShot, stopShot, typeShot, type ShotDraft } from '../app/shotDraft';
import { range } from '../app/words';
import { defaultRules } from '../engine';
import { TIMER_STOP_GUARD_MS } from '../config';
import { UndoStrip } from '../ui/bits';
import { FeltButton } from '../ui/Felt';
import { Hearing, showBars } from '../ui/Hearing';
import { Icon } from '../ui/Icon';

// The cup keeps filling a little after the lever goes down.
const stopEarly = defaultRules.esp.stop_early_g.value;
const AFTER_FLUSH = defaultRules.esp.tca_mapping.rebound_wait_s;
const JUST = 1.5; // seconds. Something that just happened shows a ring for this long

export function Timer() {
  const navigate = useNavigate();
  const { bags } = useData();
  const [draft, setDraft] = useState(() => readDraft(bags));
  const [undo, setUndo] = useUndo();
  const [now, setNow] = useState(() => Date.now());
  const running = draft?.lever_up_at != null;
  // The pump can start and stop the timer, when K wants that (src/app/pump.ts).
  const [byEar, setByEar] = useStored('pump-timer', false);
  const [flush, setFlush] = useState<{ ran_s: number; from: number; to: number } | null>(null); // it ran too short for a shot
  const [lost, setLost] = useState(false); // it stopped while something louder hid it
  const bars = useRef<HTMLSpanElement>(null);
  const ears = usePump(byEar && draft !== null, (what, at) => {
    if (what === 'lost') return setLost(running);
    const news = hearPump(draft!, what, at);
    if (!news) return;
    if (news.next === 'form') return toForm(news.draft);
    setUndo(null);
    setFlush(news.next === 'ready' ? { ran_s: news.ran_s, from: draft!.lever_up_at!, to: at } : null);
    change(news.draft);
  }, (levels) => showBars(bars.current, levels));

  useEffect(holdScreenOn, []);
  useEffect(() => {
    if (!running && !flush) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running, flush]);

  if (!draft) return <Navigate to="/" replace />;
  function change(next: ShotDraft) {
    saveDraft(next);
    setDraft(next);
    setNow(Date.now());
    setLost(false);
  }
  function toForm(next: ShotDraft) {
    saveDraft(next);
    navigate('/shots/new', { replace: true });
  }

  const elapsed = draft.lever_up_at === null ? 0 : secondsSince(draft.lever_up_at, now);
  const [low, high] = draft.time_window_s;
  const phase = !running ? 'ready' : elapsed < low ? 'early' : elapsed <= high ? 'inside' : 'late';
  // In whole seconds, the way the next screen says it: "Ran 5 s fast".
  const wait = flush && Math.ceil(AFTER_FLUSH - secondsSince(flush.to, now));
  const say = {
    ready: wait !== null ? (wait > 0 ? `After a flush, wait ${wait}\u00a0s` : 'Ready. Lift the lever')
      : { off: 'Tap as you lift the lever', asking: 'Allow the microphone', waking: 'Listening to the room', listening: 'Just lift the lever', silent: 'Tap as you lift the lever', refused: 'Tap as you lift the lever', broken: 'Tap as you lift the lever' }[ears],
    early: `Window in ${Math.ceil(low - elapsed)}\u00a0s`,
    inside: 'In the window',
    late: `${Math.max(1, Math.floor(elapsed - high))}\u00a0s past the window`,
  };
  // The screen fills like a cup: full as the shot enters the window, and full
  // again as it leaves.
  const level = phase === 'early' ? elapsed / low : phase === 'inside' ? (elapsed - low) / (high - low) : 0;

  // The big button only ever starts and stops the shot, so a missed first drip
  // can't cost the time.
  function lever() {
    const t = Date.now();
    if (draft!.lever_up_at === null) {
      setUndo(null);
      setFlush(null);
      change(startShot(draft!, t));
    } else if (t - draft!.lever_up_at >= TIMER_STOP_GUARD_MS) toForm(stopShot(draft!, t));
  }
  function restart() {
    setUndo({ text: 'Timer reset.', run: () => change(draft!) });
    change(resetTimer(draft!));
  }

  return (
    <main className={`timer ${phase}`}>
      {draft.first_drip_s !== null && <i className="timer-flow" aria-hidden="true" />}
      <div key={`${phase} level`} className="timer-level" aria-hidden="true" style={{ transform: `translateY(${100 - level * 100}%)` }}><i className="far" /><span><i /></span><i /></div>
      {running && elapsed < JUST && <i className="ring-out from-lever" aria-hidden="true" />}
      <header>
        <h1 className="visually-hidden">Shot timer</h1>
        <Link to="/" className="link" onClick={() => (running ? dropDraft(draft) : saveDraft(null))}>Cancel</Link>
        {(byEar || !running) && <Hearing on={byEar} bars={bars} onChange={setByEar} />}
        {running && <button type="button" className="link" onClick={restart}>Start again</button>}
      </header>
      <div className="timer-face">
        {phase === 'inside' && elapsed - low < JUST && <i className="ring-out" aria-hidden="true" />}
        <p className="timer-time figure" role="timer">{elapsed.toFixed(1)}<small>s</small></p>
        <p key={phase === 'ready' ? `${ears} ${wait !== null && wait > 0}` : phase} className="timer-phase">{say[phase]}</p>
        {/* VoiceOver says when the window starts and ends, not every second of the countdown. */}
        <p className="visually-hidden" aria-live="polite">{phase === 'inside' ? 'In the window' : phase === 'late' ? 'Past the window' : phase === 'early' && draft.by_ear ? 'The pump started. Timing.' : ''}</p>
      </div>
      <dl className="stats">
        <div className="stat stop-at"><dt>Lever down at</dt><dd><span className="figure">{draft.plan.yield_g - stopEarly} g</span><span className="stat-note">{draft.plan.yield_g} g after the last drips</span></dd></div>
        <div className="stat"><dt>Aim for</dt><dd><span className="figure">{range(draft.time_window_s, 's')}</span></dd></div>
      </dl>
      <div className="timer-second">
        {!running && (undo
          ? <UndoStrip undo={undo} onDone={() => setUndo(null)} />
          : flush
          ? <div className="heard" role="status"><p>The pump ran {flush.ran_s.toFixed(1)} s: too short for a shot.</p><button type="button" className="link" onClick={() => toForm(stopShot(startShot(draft, flush.from), flush.to))}>It was a shot</button></div>
          : ears === 'refused' || ears === 'broken' || ears === 'silent'
          ? <p className="heard" role="status">{{ refused: 'The app may not use the microphone. It asks again when you next open the app.', broken: 'There is no microphone to listen with.', silent: 'Nothing comes from the microphone yet, so use the button.' }[ears]}</p>
          : <button type="button" className="link" onClick={() => toForm(typeShot(draft, Date.now()))}>Type the time instead</button>)}
        {running && lost && <p className="heard" role="status">It got too loud to hear the pump. Tap when the lever is down.</p>}
        {running && !lost && (draft.first_drip_s === null
          ? <FeltButton className="button drip" onClick={() => change(markDrip(draft, Date.now()))}>First drip</FeltButton>
          : <p className="dripped"><Icon name="drop" />First drip at {draft.first_drip_s.toFixed(1)} s</p>)}
      </div>
      <FeltButton className="timer-button" data-grows={running ? undefined : true} onClick={lever}><Icon name="lever" />{running ? 'Lever down' : 'Lever up'}{running && <small>Stops the timer</small>}</FeltButton>
    </main>
  );
}
