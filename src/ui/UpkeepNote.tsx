import { Link } from 'react-router';
import { useStored, type Data, type Undo } from '../app/data';
import { dueNow, howFar, upkeep } from '../app/upkeep';
import { localDate } from '../lib/dates';
import { JobPicture } from './JobPicture';
import { jobDone } from './jobDone';

// On Dial in: the job that is due. "Later" puts it away until tomorrow.
export function UpkeepNote({ data, now, onDone }: { data: Data; now: Date; onDone: (undo: Undo) => void }) {
  const [later, setLater] = useStored<string | null>('upkeep-later', null);
  const today = localDate(now);
  const state = dueNow(upkeep(data, now), later, today);
  if (!state) return null;
  const { job } = state;
  return (
    <div className="banner note with-picture">
      <JobPicture {...state} small />
      <div><strong>Time to {job.name.toLowerCase()}</strong><p>{howFar(state)}. <Link to="/settings/upkeep">How to do it</Link></p></div>
      <div className="buttons">
        <button type="button" className="button small" onClick={() => void jobDone(job, data).then((undo) => undo && onDone(undo))}>Done</button>
        <button type="button" className="button small" onClick={() => setLater(today)}>Later</button>
      </div>
    </div>
  );
}
