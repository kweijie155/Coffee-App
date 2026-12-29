// Records a job as done, for the Upkeep page and the reminder on Dial in.
import type { Data, Undo } from '../app/data';
import { doneEvent } from '../app/upkeep';
import { defaultRules, type UpkeepJob } from '../engine';
import { changeSettings, db, logEvent } from '../storage/db';

export const RESTART = 'The app then starts learning your grinder again. Your log stays in History.';

// What it means for the app's learning (guardrails and learning.re_anchor_on in
// espresso_rules.json).
export const AFTER = {
  maintenance: `The next ${defaultRules.esp.guardrails.post_maintenance_shots_excluded} shots don't teach the app anything.`,
  burrs: 'Calibration starts again, because the dial no longer gives the same grind.',
  water_profile: 'The next shot doesn\'t teach the app anything.',
};

// Gives back the way to undo it, or null when K said no.
export async function jobDone(job: UpkeepJob, { settings: { chirp_point }, shots, brews }: Data): Promise<Undo | null> {
  const burrs = job.after === 'burrs';
  const chirp = burrs && chirp_point !== null; // measured from the old zero, so it could be unsafe now
  if (burrs && (chirp || shots.length + brews.length > 0) && !window.confirm(`Did you clean the burrs? ${RESTART}${chirp ? ' Your chirp point is cleared too, because the dial\'s zero may have moved.' : ''}`)) return null;
  if (chirp) await changeSettings({ chirp_point: null }, { log: false });
  const { type, detail } = doneEvent(job);
  const id = await logEvent(type, detail);
  return {
    text: `Done: ${job.name.toLowerCase()}.${job.after === 'maintenance' || job.after === 'water_profile' ? ` ${AFTER[job.after]}` : ''}`,
    run: () => {
      void db.events.delete(id);
      if (chirp) void changeSettings({ chirp_point }, { log: false });
    },
  };
}
