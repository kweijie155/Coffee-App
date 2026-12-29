import { useData, useNow, useUndo, type Data } from '../app/data';
import { amount, howFar, totals, upkeep, type JobState } from '../app/upkeep';
import { defaultRules, type UpkeepJob } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { changeSettings } from '../storage/db';
import { Heading, Page, UndoStrip } from '../ui/bits';
import { useGlide } from '../ui/glide';
import { Icon, type IconName } from '../ui/Icon';
import { AFTER, jobDone } from '../ui/jobDone';
import { JobPicture, JobTick } from '../ui/JobPicture';
import { SavedNumber } from '../ui/SavedNumber';
import { Gear } from '../ui/Scenes';
import { Sum } from '../ui/Sum';

// What the gear has done, and what it needs. The numbers are in maintenance.json.
export function Upkeep() {
  const data = useData();
  const now = useNow(3_600_000);
  const [undo, setUndo] = useUndo();
  const { shots, brews, ground_g, since } = totals(data);
  const jobs = upkeep(data, now);
  // A card gets shorter when its job is done, and what is under it glides along.
  const glide = useGlide('.upkeep > section', jobs.map((j) => j.lastDone).join());
  const done = (job: UpkeepJob) => {
    glide();
    void jobDone(job, data).then((undo) => undo && setUndo({ ...undo, run: () => { glide(); undo.run(); } }));
  };
  const { after_every_session, as_needed, never } = defaultRules.upkeep;
  const care: [IconName, { text: string; source: string }][] = [['drop', after_every_session], ...as_needed.map((x): [IconName, typeof x] => ['wrench', x]), ['close', never]];
  return (
    <Page title="Upkeep" back="/settings" className="upkeep">
      <section className="gear-total">
        <Gear />
        <dl className="gear-sums">
          <Total name={shots === 1 ? 'shot' : 'shots'} sum={String(shots)} />
          <Total name="ground" sum={ground_g < 1000 ? `${Math.round(ground_g)}\u00a0g` : `${(ground_g / 1000).toFixed(1)}\u00a0kg`} />
          <Total name={brews === 1 ? 'brew' : 'brews'} sum={String(brews)} />
        </dl>
        <p className="hint">{since ? `In your log since ${longDate(since)}.` : 'Your first shot or brew starts the count.'}</p>
      </section>
      {jobs.map((state) => <Job key={state.job.id} state={state} data={data} today={localDate(now)} onDone={() => done(state.job)} />)}
      <section className="card">
        <Heading icon="book">Good to know</Heading>
        <ul className="care">{care.map(([icon, { text, source }]) => <li key={text}><Icon name={icon} /><p>{text}</p><p className="hint">Source: {source}.</p></li>)}</ul>
      </section>
      {undo && <div className="action-bar"><UndoStrip undo={undo} onDone={() => setUndo(null)} /></div>}
    </Page>
  );
}

// VoiceOver hears the sum itself, not how it counts up.
const Total = ({ name, sum }: { name: string; sum: string }) => <div><dt>{name}</dt><dd><span className="visually-hidden">{sum}</span><span aria-hidden="true"><Sum of={sum} wait={320} ms={760} /></span></dd></div>;

function Job({ state, data, today, onDone }: { state: JobState; data: Data; today: string; onDone: () => void }) {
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
          {lastDone === today ? <span className="job-done">Done today</span> : <small>{lastDone ? `Last done ${longDate(lastDone)}` : 'Not recorded yet'}</small>}
        </div>
        {lastDone === today ? <JobTick /> : <button type="button" className={due ? 'button small primary' : 'button small'} aria-label={`Done: ${job.name}`} onClick={onDone}>Done</button>}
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
