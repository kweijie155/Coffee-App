import { useRef, useState } from 'react';
import { useData } from '../app/data';
import { localDate, longDate } from '../lib/dates';
import { describeBackup, readBackup, restoreBackup, type Backup } from '../storage/backup';
import { Banner } from '../ui/bits';
import { exportNow } from './exportNow';

// Save everything to a file, or bring a file back. Setup shows only the second half.
export function BackupSection({ restoreOnly = false }: { restoreOnly?: boolean }) {
  const data = useData();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'note' | 'error'; text: string } | null>(null);
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [copySaved, setCopySaved] = useState(false);
  const hasData = data.bags.length + data.shots.length + data.brews.length > 0;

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
      <h2>{restoreOnly ? 'Used this app before?' : 'Backup'}</h2>
      <p>{restoreOnly ? 'Bring back your bags, shots, brews and settings from a backup file.' : `Everything stays on this phone. ${data.backup ? `Last backup: ${longDate(localDate(new Date(data.backup.last_export_at)))}.` : 'You have no backup yet.'}`}</p>
      <div className="buttons">
        {!restoreOnly && <button type="button" className="button" onClick={() => void exportFile()}>Save a backup</button>}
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
