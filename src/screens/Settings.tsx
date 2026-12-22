import { useRef, useState } from 'react';
import { useData } from '../app/data';
import { isAbove, readNumber } from '../app/numbers';
import { FEED, range } from '../app/words';
import { APP_VERSION } from '../config';
import { defaultRules, type FeedMethod } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { describeBackup, readBackup, restoreBackup, type Backup } from '../storage/backup';
import { db, newId } from '../storage/db';
import type { Settings as SettingsRow } from '../storage/types';
import { Banner, Choice, NumberField, Page, Tick } from '../ui/bits';
import { exportNow } from './exportNow';

export function Settings() {
  const data = useData();
  const { settings } = data;
  const { rpm, dial } = defaultRules.gear.grinder;
  const { storage } = defaultRules.gear;

  async function change(changes: Partial<SettingsRow>) {
    const [field] = Object.keys(changes) as (keyof SettingsRow)[];
    if (settings[field] === changes[field]) return;
    await db.transaction('rw', db.settings, db.events, async () => {
      await db.settings.put({ ...settings, ...changes });
      // Gear changes are logged, so learning can tell shots before and after
      // apart later on.
      if (field !== 'storage_temp_c') {
        await db.events.add({ id: newId(), type: 'gear_changed', at: new Date().toISOString(), detail: { field, from: settings[field], to: changes[field] } });
      }
    });
  }

  return (
    <Page title="Settings">
      <section className="card">
        <h2>Espresso gear</h2>
        <SavedNumber label="Basket size" unit="g" saved={settings.basket_rated_g} valid={(n) => isAbove(n, 0)} problem="Enter the size in grams, for example 18." onSave={(n) => void change({ basket_rated_g: n === null ? null : Math.round(n * 10) / 10 })} hint="The number stamped on the basket. Leave it empty if you don't know it." />
        <details className="help">
          <summary>No number on it? Use the coin test</summary>
          <p>Tamp a dose, lay a clean coin on the puck, lock the portafilter in without brewing, then take it out. A slight mark is right. A deep mark means too much coffee, and no mark means there's room for more. Enter the largest dose that leaves only a slight mark.</p>
        </details>
        <Choice label="How you feed the beans" options={Object.entries(FEED).map(([value, label]) => ({ value: value as FeedMethod, label }))} value={settings.feed_method} onChange={(feed_method) => void change({ feed_method })} />
        <SavedNumber label="Grinder RPM for espresso" unit="RPM" saved={settings.espresso_rpm} valid={(n) => n >= rpm.min && n <= rpm.max} problem={`Your grinder runs from ${rpm.min} to ${rpm.max} RPM.`} onSave={(espresso_rpm) => void change({ espresso_rpm })} hint={`${range([rpm.min, rpm.max], 'RPM')}. Keep it the same from shot to shot.`} />
        <Tick label="I use a puck screen" checked={settings.puck_screen} onChange={(puck_screen) => void change({ puck_screen })} />
        <SavedNumber label="Chirp point (optional)" saved={settings.chirp_point} valid={(n) => n >= dial.min && n <= dial.max} problem={`Enter a dial setting from ${dial.min} to ${dial.max}.`} onSave={(chirp_point) => void change({ chirp_point })} hint="The setting where the burrs just start to touch. If you enter it, the app never suggests grinding close to it." />
      </section>
      <section className="card">
        <h2>Where you keep your beans</h2>
        <Choice label="Room" hideLabel options={[{ value: storage.default_if_unknown, label: `No air-con (${storage.default_if_unknown} °C)` }, { value: storage.aircon_default, label: `Air-con (${storage.aircon_default} °C)` }]} value={settings.storage_temp_c} onChange={(storage_temp_c) => void change({ storage_temp_c })} />
        <p className="hint">Warm rooms age beans faster, and the grind follows their age.</p>
      </section>
      <BackupSection />
      <p className="hint versions">App version {APP_VERSION}. Knowledge bank version {defaultRules.esp.version}.</p>
    </Page>
  );
}

// Saves when K leaves the field, and only if the number makes sense.
function SavedNumber({ label, unit, saved, valid, problem, onSave, hint }: { label: string; unit?: string; saved: number | null; valid: (n: number) => boolean; problem: string; onSave: (n: number | null) => void; hint: string }) {
  const [text, setText] = useState(saved === null ? '' : String(saved));
  const n = readNumber(text);
  const ok = n === null || valid(n);
  const [left, setLeft] = useState(false);
  return (
    <div onBlur={() => { setLeft(true); if (ok) onSave(n); }} onFocus={() => setLeft(false)}>
      <NumberField label={label} unit={unit} value={text} onChange={setText} hint={hint} error={left && !ok ? `${problem} Not saved.` : undefined} />
    </div>
  );
}

function BackupSection() {
  const data = useData();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'note' | 'error'; text: string } | null>(null);
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [copySaved, setCopySaved] = useState(false);
  const hasData = data.bags.length > 0 || data.shots.length > 0;

  async function pick(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    setIncoming(null);
    setCopySaved(false);
    const result = await readBackup(await file.text());
    if (result.ok) setIncoming(result.backup);
    else setMessage({ tone: 'error', text: `This file can't be imported. ${result.problems.join(' ')} Nothing was changed.` });
  }
  async function exportFile(): Promise<boolean> {
    const result = await exportNow();
    setMessage({ tone: 'note', text: result === 'saved' ? 'Backup saved.' : 'Backup cancelled.' });
    return result === 'saved';
  }
  async function replace() {
    try {
      await restoreBackup(incoming!);
      setMessage({ tone: 'note', text: `Imported ${describeBackup(incoming!)}.` });
      setIncoming(null);
    } catch (e) {
      setMessage({ tone: 'error', text: `The import failed, and your data is unchanged. (${(e as Error).message})` });
    }
  }

  return (
    <section className="card">
      <h2>Backup</h2>
      <p>Everything stays on this phone. {data.backup ? `Last backup: ${longDate(localDate(new Date(data.backup.last_export_at)))}.` : 'You have no backup yet.'}</p>
      <div className="buttons">
        <button type="button" className="button" onClick={() => void exportFile()}>Save a backup</button>
        <button type="button" className="button" onClick={() => input.current?.click()}>Import a backup</button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {incoming && (
        <div className="import-check">
          <p><strong>This backup has {describeBackup(incoming)}</strong>, saved on {longDate(localDate(new Date(incoming.exported_at)))}. Importing replaces everything on this phone.</p>
          {hasData && !copySaved && <p>Save a copy of what's here first, in case you want it back.</p>}
          <div className="buttons">
            {hasData && !copySaved
              ? <button type="button" className="button primary" onClick={() => void exportFile().then(setCopySaved)}>Save a copy first</button>
              : <button type="button" className="button danger" onClick={() => void replace()}>Replace everything</button>}
            <button type="button" className="button" onClick={() => setIncoming(null)}>Cancel</button>
          </div>
        </div>
      )}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
    </section>
  );
}
