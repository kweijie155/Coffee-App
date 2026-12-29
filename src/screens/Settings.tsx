import { useState } from 'react';
import { Link } from 'react-router';
import { useData, useNow, useStored, type Data } from '../app/data';
import { activeFilterAnchor, filterAnchorCandidate } from '../app/filterLearning';
import { activeAnchor, anchorCandidate } from '../app/learning';
import { monthsSince } from '../app/setup';
import { howFar, nextUp, upkeep } from '../app/upkeep';
import { basketWords, dial, FEED, PAPER, range } from '../app/words';
import { useHelper } from '../claude/useHelper';
import { APP_VERSION } from '../config';
import { defaultRules, type FeedMethod } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { changeSettings, logEvent, PAPERS } from '../storage/db';
import type { Anchor, AppEvent, FilterAnchor } from '../storage/types';
import { AnchorCard, AnchorFacts, anchorSource, FilterAnchorCard, FilterAnchorFacts } from '../ui/AnchorCard';
import { Banner, Choice, Field, Heading, Page, Tick } from '../ui/bits';
import { AFTER, RESTART } from '../ui/jobDone';
import { JobPicture } from '../ui/JobPicture';
import { RoomTemp } from '../ui/RoomTemp';
import { SavedNumber } from '../ui/SavedNumber';
import { BackupSection } from './BackupSection';

const { grinder: { rpm, dial: turns }, filter_brewer: brewer } = defaultRules.gear;

export function Settings() {
  const data = useData();
  const { settings } = data;
  const [screenChanged, setScreenChanged] = useState(false);
  const [byEar, setByEar] = useStored('pump-timer', false);
  // Before anything is logged there is nothing to start again.
  const sure = (question: string, logged: unknown[]) => logged.length === 0 || window.confirm(`${question} ${RESTART}`);

  function changeScreen(puck_screen: boolean) {
    if (!sure(puck_screen ? 'Add a puck screen? It takes up room above the coffee.' : 'Stop using the puck screen?', data.shots)) return;
    void changeSettings({ puck_screen });
    setScreenChanged(true);
  }

  return (
    <Page title="Settings">
      <section className="card">
        <Heading icon="espresso">Espresso gear</Heading>
        <div className="setting-row"><div><strong>Basket</strong><span>{basketWords(settings)}</span></div><Link className="button small" to="/settings/basket">Change</Link></div>
        <Choice label="How you feed the beans" options={Object.entries(FEED).map(([value, label]) => ({ value: value as FeedMethod, label }))} value={settings.feed_method} onChange={(feed_method) => void changeSettings({ feed_method })} />
        <p className="hint">Each way of feeding has its own grinder anchor, because the same setting pours at a different speed.</p>
        <SavedNumber key={`espresso_rpm ${settings.espresso_rpm}`} label="Grinder RPM for espresso" unit="RPM" saved={settings.espresso_rpm} valid={(n) => n >= rpm.min && n <= rpm.max} problem={`Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`} onSave={(espresso_rpm) => void changeSettings({ espresso_rpm })} hint={`${range([rpm.min, rpm.max], 'RPM')}. Keep it the same from shot to shot.`} />
        <Tick label="I use a puck screen" checked={settings.puck_screen} onChange={changeScreen} />
        {screenChanged && <Banner tone="warn"><strong>Test your basket again.</strong><span>The space above the coffee has changed, so the largest dose may have too.</span><Link className="button small" to="/settings/basket">Do the coin test</Link></Banner>}
        <Tick label="The sound of the pump starts and stops the shot timer" checked={byEar} onChange={setByEar} />
        <p className="hint">A try-out: it knows how such a pump sounds, but it hasn't met yours yet. The buttons keep working. The phone listens only while the shot timer is open, and nothing is recorded or sent. Music from another app can stop for it.</p>
        <SavedNumber key={`chirp_point ${settings.chirp_point}`} label="Chirp point (optional)" saved={settings.chirp_point} valid={(n) => n >= turns.min && n <= turns.max} problem={`Enter a dial setting from ${turns.min} to ${turns.max}.`} onSave={(chirp_point) => void changeSettings({ chirp_point })} hint="The setting where the burrs just start to touch. If you enter it, the app never suggests grinding close to it." />
        <details className="help">
          <summary>How to find it</summary>
          <p>Take the beans out and let the grinder run empty. Move the dial finer, slowly, until you hear the first faint chirp, then go coarser straight away. Never leave it running there. You can skip this: it's only a safety limit.</p>
        </details>
      </section>
      <section className="card">
        <Heading icon="filter">Filter gear</Heading>
        <div className="setting-row"><div><strong>Brewer</strong><span>Hario V60 Switch {brewer.size}, {brewer.material}</span></div></div>
        <Field label="Paper" hint="Papers drain at different speeds, so each has its own grinder anchor. Go back to an earlier paper and its anchor comes back too.">
          {(p) => <select {...p} value={settings.filter_paper} onChange={(e) => void changeSettings({ filter_paper: e.target.value })}>{PAPERS.map((id) => <option key={id} value={id}>{PAPER[id]}</option>)}</select>}
        </Field>
      </section>
      <Anchors data={data} />
      <UpkeepRow data={data} />
      <Changes data={data} sure={(question) => sure(question, [...data.shots, ...data.brews])} />
      <TasteCheckRow data={data} />
      <section className="card">
        <Heading icon="jar">Where you keep your beans</Heading>
        <RoomTemp value={settings.storage_temp_c} />
      </section>
      <ClaudeRow />
      <BackupSection />
      <p className="hint versions">App version {APP_VERSION}. Knowledge bank version {defaultRules.esp.version}.</p>
    </Page>
  );
}

// One anchor per way of feeding, one for the paper in use, and the others as
// history.
function Anchors({ data }: { data: Data }) {
  const { log, settings } = data;
  const feeds = (Object.keys(FEED) as FeedMethod[]).map((feed) => ({ feed, anchor: activeAnchor(log, feed), newer: anchorCandidate(log, feed) }));
  const filter = activeFilterAnchor(log.filter);
  const newerBrew = filterAnchorCandidate(log.filter);
  const inUse = [...feeds.map((f) => f.anchor), filter].map((a) => a?.id);
  const old = [...data.anchors, ...data.filterAnchors].filter((a) => !inUse.includes(a.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const mine = feeds.find((f) => f.feed === settings.feed_method)!;
  const [offer, setOffer] = useState<'shot' | 'brew' | null>(null);
  const notNow = <button type="button" className="button" onClick={() => setOffer(null)}>Not now</button>;
  const usedFor = (a: Anchor | FilterAnchor) => (a.kind === 'filter' ? `filter with ${PAPER[a.filter_paper]}` : FEED[a.feed_method].toLowerCase());

  async function startAgain() {
    if (window.confirm(`Start calibrating again? ${RESTART}`)) await logEvent('re_anchor');
  }
  return (
    <section className="card">
      <Heading icon="anchor">Grinder anchors</Heading>
      <p>An anchor is the setting that gave you a balanced cup. The app works out other coffees from it.</p>
      {feeds.map(({ feed, anchor }) => (
        <details key={feed} className="anchor">
          <summary><span>Espresso: {FEED[feed].toLowerCase()}</span><strong className="figure">{anchor ? dial(anchor.setting) : 'None yet'}</strong></summary>
          {anchor ? <AnchorFacts anchor={anchor} data={data} /> : <p className="hint">The app offers to save one after your next balanced straight shot fed this way.</p>}
        </details>
      ))}
      <details className="anchor">
        <summary><span>Filter: {PAPER[settings.filter_paper]}</span><strong className="figure">{filter ? dial(filter.setting) : 'None yet'}</strong></summary>
        {filter ? <FilterAnchorFacts anchor={filter} data={data} /> : <p className="hint">The app offers to save one after your next balanced brew with this paper.</p>}
      </details>
      {mine.newer && offer !== 'shot' && <button type="button" className="button" onClick={() => setOffer('shot')}>{mine.anchor ? 'Use a newer balanced shot' : 'Save a balanced shot as the anchor'}</button>}
      {mine.newer && offer === 'shot' && <AnchorCard shot={mine.newer} data={data} onSaved={() => setOffer(null)}>{notNow}</AnchorCard>}
      {newerBrew && offer !== 'brew' && <button type="button" className="button" onClick={() => setOffer('brew')}>{filter ? 'Use a newer balanced brew' : 'Save a balanced brew as the filter anchor'}</button>}
      {newerBrew && offer === 'brew' && <FilterAnchorCard brew={newerBrew} data={data} onSaved={() => setOffer(null)}>{notNow}</FilterAnchorCard>}
      {old.length > 0 && (
        <details>
          <summary>Other anchors ({old.length})</summary>
          <ul className="plain">{old.map((a) => <li key={a.id}>{dial(a.setting)}, {usedFor(a)} ({anchorSource(a, data)})</li>)}</ul>
        </details>
      )}
      {data.shots.length + data.brews.length > 0 && <button type="button" className="link" onClick={() => void startAgain()}>Start calibrating again</button>}
    </section>
  );
}

// The job that comes first, and the way to all of them.
function UpkeepRow({ data }: { data: Data }) {
  const next = nextUp(upkeep(data, useNow(3_600_000)));
  return (
    <section className="card">
      <Heading icon="brush">Upkeep</Heading>
      <div className="job-head">
        {next && <JobPicture {...next} small />}
        <div className="job-words"><strong>{next ? next.job.name : 'No reminders'}</strong><small>{next ? `${next.due ? 'Due. ' : ''}${howFar(next)}.` : 'You switched them all off.'}</small></div>
        <Link className="button small" to="/settings/upkeep">Open</Link>
      </div>
    </section>
  );
}

// What the app can't see for itself, and what isn't upkeep. Each of these changes what
// shots can teach (guardrails and learning.re_anchor_on in espresso_rules.json).
function Changes({ data, sure }: { data: Data; sure: (question: string) => boolean }) {
  const last = (is: (e: AppEvent) => boolean) => data.events.filter(is).map((e) => e.at).sort().at(-1);
  const field = (name: string) => (e: AppEvent) => e.type === 'gear_changed' && e.detail?.field === name;
  const rows = [
    {
      name: 'Burrs swapped or put back, or the dial reset', note: 'Starts calibration again.', at: last(field('burrs')),
      record: async () => {
        const question = 'Did you swap or put back the burrs, or reset the dial?';
        // The chirp point was measured from the old zero, so it could be unsafe now.
        const chirp = data.settings.chirp_point !== null;
        if (chirp ? !window.confirm(`${question} ${RESTART} Your chirp point is cleared too, because the dial's zero may have moved.`) : !sure(question)) return;
        if (chirp) await changeSettings({ chirp_point: null });
        await logEvent('gear_changed', { field: 'burrs' });
      },
    },
    {
      name: 'Different water', note: AFTER.water_profile, at: last(field('water_profile')),
      record: () => window.confirm('Record that you changed your water just now? The app won\'t learn from the next shot.') && logEvent('gear_changed', { field: 'water_profile', job: null }),
    },
  ];
  return (
    <section className="card">
      <Heading icon="wrench">Did something change?</Heading>
      <p>Record it before your next shot, so the app doesn't blame the coffee. Cleaning and a new water filter are under Upkeep.</p>
      {rows.map((r) => (
        <div key={r.name} className="setting-row">
          <div><strong>{r.name}</strong><span>{r.note}{r.at && ` Last recorded ${longDate(localDate(new Date(r.at)))}.`}</span></div>
          <button type="button" className="button small" aria-label={`Record: ${r.name}`} onClick={() => void r.record()}>Record</button>
        </div>
      ))}
    </section>
  );
}

function ClaudeRow() {
  const [helper] = useHelper();
  return (
    <section className="card">
      <Heading icon="chat">Claude</Heading>
      <div className="setting-row">
        <div><strong>One tap to Claude</strong><span>{helper ? `Connected. ${helper.model} answers.` : 'It reads bags that your phone can\'t. Not set up, so for now you ask in the Claude app.'}</span></div>
        <Link className="button small" to="/settings/claude">{helper ? 'Open' : 'Set up'}</Link>
      </div>
    </section>
  );
}

function TasteCheckRow({ data }: { data: Data }) {
  const done = data.settings.taste_calibration;
  const now = useNow(3_600_000);
  const months = done && monthsSince(done.at, now);
  return (
    <section className="card">
      <Heading icon="spoon">Your taste</Heading>
      <div className="setting-row">
        <div>
          <strong>Reference cups</strong>
          <span>{done ? `${done.score} of ${done.answers.length} right on ${longDate(localDate(new Date(done.at)))}${done.swapped ? ', with sour and bitter swapped' : ''}.` : 'Not done yet.'}{months !== null && months >= defaultRules.tasting.reference_cups.repeat_every_months[0] && ' Time to do it again.'}</span>
        </div>
        <Link className="button small" to="/settings/taste">{done ? 'Do it again' : 'Start'}</Link>
      </div>
    </section>
  );
}
