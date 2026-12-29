import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useStored, type Data, type Undo } from '../app/data';
import { calm } from '../app/device';
import { monthsSince } from '../app/setup';
import { dueNow, howFar, upkeep, type JobState } from '../app/upkeep';
import { defaultRules } from '../engine';
import { localDate } from '../lib/dates';
import { backupReminder } from '../storage/backup';
import { Banner } from '../ui/bits';
import { useGhost } from '../ui/ghost';
import { useGlide } from '../ui/glide';
import { jobDone } from '../ui/jobDone';
import { JobPicture, JobTick } from '../ui/JobPicture';
import { EXPORT_FAILED, exportNow } from './exportNow';

// At the end of Dial in: what is due, and what K may want to do some time. When one goes,
// what is under it glides up.
export function Reminders({ data, now, onUndo }: { data: Data; now: Date; onUndo: (undo: Undo) => void }) {
  const [turn, setTurn] = useState(0);
  const glide = useGlide('.dial-in > :not(.reminders, .action-bar), .reminders > *', turn);
  function goes() {
    glide();
    setTurn((n) => n + 1);
  }
  return (
    <div className="reminders">
      <UpkeepNote data={data} now={now} onDone={onUndo} onGoes={goes} />
      <TasteNote data={data} now={now} onGoes={goes} />
      <BackupNote data={data} now={now} />
    </div>
  );
}

const SHOWS_MS = 1500; // how long a job that K has just done stays, to show it

// The job that is due. "Later" puts it away until tomorrow.
function UpkeepNote({ data, now, onDone, onGoes }: { data: Data; now: Date; onDone: (undo: Undo) => void; onGoes: () => void }) {
  const [later, setLater] = useStored<string | null>('upkeep-later', null);
  const [held, setHeld] = useState<string | null>(null); // or the next one would take its place at once
  const today = localDate(now);
  const jobs = upkeep(data, now);
  const state = jobs.find((s) => s.job.id === held) ?? dueNow(jobs, later, today);
  const done = held !== null && state?.lastDone === today;
  const letGo = useEffectEvent(() => {
    onGoes();
    setHeld(null);
  });
  useEffect(() => {
    if (!done) return;
    const wait = setTimeout(letGo, SHOWS_MS);
    return () => clearTimeout(wait);
  }, [done]);
  if (!state) return null;
  const { job } = state;

  async function finish() {
    if (!calm()) setHeld(job.id);
    const undo = await jobDone(job, data);
    if (undo) onDone(undo);
    else setHeld(null);
  }
  function putAway() {
    onGoes();
    setHeld(null);
    setLater(today);
  }
  return <DueJob key={job.id} state={state} done={done} onDone={() => void finish()} onLater={putAway} />;
}

const DueJob = ({ state, done, onDone, onLater }: { state: JobState; done: boolean; onDone: () => void; onLater: () => void }) => (
  <div className="banner note with-picture">
    <JobPicture {...state} small />
    {done
      ? <div><strong>{state.job.name}</strong><p className="job-done">Done today</p></div>
      : <div><strong>Time to {state.job.name.toLowerCase()}</strong><p>{howFar(state)}. <Link to="/settings/upkeep">How to do it</Link></p></div>}
    <div className="buttons">
      {done ? <JobTick /> : <button type="button" className="button small" onClick={onDone}>Done</button>}
      <button type="button" className="button small" disabled={done} onClick={onLater}>Later</button>
    </div>
  </div>
);

// The reference cups were skipped, or it has been a few months (10).
function TasteNote({ data, now, onGoes }: { data: Data; now: Date; onGoes: () => void }) {
  const done = data.settings.taste_calibration;
  const [hidden, setHidden] = useStored<string | null>('taste-note', null);
  const months = done ? monthsSince(done.at, now) : null;
  const key = done?.at ?? 'never';
  if (hidden === key || (months !== null && months < defaultRules.tasting.reference_cups.repeat_every_months[1])) return null;
  return (
    <Banner>
      <span>{months === null ? 'You haven\'t done the taste check yet.' : `Your last taste check was ${months} months ago.`} It takes {defaultRules.tasting.reference_cups.minutes} minutes, and shows how well you tell sour from bitter.</span>
      <div className="buttons">
        <Link className="button small" to="/settings/taste">Do it now</Link>
        <button type="button" className="button small" onClick={() => { onGoes(); setHidden(key); }}>Not now</button>
      </div>
    </Banner>
  );
}

function BackupNote({ data, now }: { data: Data; now: Date }) {
  const reminder = backupReminder(data.shots.length + data.brews.length, data.backup, now);
  return reminder && <SaveBackup reminder={reminder} />;
}

function SaveBackup({ reminder }: { reminder: string }) {
  const [failed, setFailed] = useState(false);
  const note = useRef<HTMLDivElement>(null);
  useGhost(note, 'thins-out');
  return (
    <div ref={note}>
      <Banner>
        <span>{reminder}</span>
        {failed && <span role="alert">{EXPORT_FAILED}</span>}
        <button type="button" className="button small" onClick={() => void exportNow().then((r) => setFailed(r === 'failed'))}>Save backup</button>
      </Banner>
    </div>
  );
}
