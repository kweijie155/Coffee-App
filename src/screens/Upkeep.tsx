import { useData, useNow, useUndo, type Data, type Undo } from '../app/data';
import { amount, howFar, totals, upkeep, type JobState } from '../app/upkeep';
import { defaultRules } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { changeSettings } from '../storage/db';
import { Heading, Page, UndoStrip } from '../ui/bits';
import { Icon, type IconName } from '../ui/Icon';
import { AFTER, jobDone } from '../ui/jobDone';
import { JobPicture } from '../ui/JobPicture';
import { SavedNumber } from '../ui/SavedNumber';
import { Gear } from '../ui/Scenes';

// What the gear has done, and what it needs. The numbers are in maintenance.json.
export function Upkeep() {
  const data = useData();
  const now = useNow(3_600_000);
  const [undo, setUndo] = useUndo();
  const { shots, brews, ground_g, since } = totals(data);
  const { after_every_session, as_needed, never } = defaultRules.upkeep;
  const care: [IconName, { text: string; source: string }][] = [['drop', after_every_session], ...as_needed.map((x): [IconName, typeof x] => ['wrench', x]), ['close', never]];
  return (
    <Page title="Upkeep" back="/settings">
      <section className="gear-total">
        <Gear />
        <dl className="gear-sums">
          <div><dt>{shots === 1 ? 'shot' : 'shots'}</dt><dd>{shots}</dd></div>
          <div><dt>ground</dt><dd>{ground_g < 1000 ? `${Math.round(ground_g)}\u00a0g` : `${(ground_g / 1000).toFixed(1)}\u00a0kg`}</dd></div>
          <div><dt>{brews === 1 ? 'brew' : 'brews'}</dt><dd>{brews}</dd></div>
        </dl>
        <p className="hint">{since ? `In your log since ${longDate(since)}.` : 'Your first shot or brew starts the count.'}</p>
      </section>
      {upkeep(data, now).map((state) => <Job key={state.job.id} state={state} data={data} today={localDate(now)} onDone={setUndo} />)}
      <section className="card">
        <Heading icon="book">Good to know</Heading>
        <ul className="care">{care.map(([icon, { text, source }]) => <li key={text}><Icon name={icon} /><p>{text}</p><p className="hint">Source: {source}.</p></li>)}</ul>
      </section>
      {undo && <div className="action-bar"><UndoStrip undo={undo} onDone={() => setUndo(null)} /></div>}
    </Page>
  );
}

function Job({ state, data, today, onDone }: { state: JobState; data: Data; today: string; onDone: (undo: Undo) => void }) {
  const { job, every, lastDone, due } = state;
  const { upkeep: own } = data.settings;
  function remind(n: number | null) {
    const { [job.id]: _, ...others } = own.every;
    void changeSettings({ upkeep: { ...own, every: n === job.every ? others : { ...others, [job.id]: n } } }); // the usual number is not K's own
  }
  return (
    <section className="card job">
      <div className="job-head">
        <JobPicture {...state} />
        <div className="job-words">
          <h2>{job.name}</h2>
          <p>{due ? <><span className="job-due">Due</span>{amount(job, state.used)}</> : howFar(state)}</p>
          {lastDone === today ? <span className="job-done"><Icon name="check" />Done today</span> : <small>{lastDone ? `Last done ${longDate(lastDone)}` : 'Not recorded yet'}</small>}
        </div>
        {lastDone !== today && <button type="button" className={due ? 'button small primary' : 'button small'} aria-label={`Done: ${job.name}`} onClick={() => void jobDone(job, data).then((undo) => undo && onDone(undo))}>Done</button>}
      </div>
      <details>
        <summary>How, why and how often</summary>
        <ol>{job.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        <p>{job.why}{job.after && ` ${AFTER[job.after]}`}</p>
        <SavedNumber key={every} label="Remind me after" unit={job.unit === 'months' ? 'months' : 'days of use'} saved={every} valid={(n) => Number.isInteger(n) && n >= 1} problem="Enter a whole number, 1 or more." onSave={remind} hint={`Usually ${amount(job, job.every ?? job.suggested!)}. Leave it empty for no reminder.`} />
        <p className="hint">Where the number comes from: {job.source}.</p>
      </details>
    </section>
  );
}
