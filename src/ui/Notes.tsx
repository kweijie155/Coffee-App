import { showOnScreen } from '../app/device';
import { defaultRules, type Recommendation } from '../engine';
import { Banner } from './bits';

// Warnings to see before using a recipe: about the beans, or about the grind beside
// its number. The full text is further down, and a tap goes there.
const NOTES = { fresh: 'Still fresh', guess: 'Low confidence', uncalibrated: 'Uncalibrated' };
type Tag = keyof typeof NOTES | false | null | undefined | '';

export function Notes({ tags }: { tags: Tag[] }) {
  const shown = tags.filter((t): t is keyof typeof NOTES => Boolean(t));
  if (shown.length === 0) return null;
  return shown.map((t) => <button key={t} type="button" className="note-tag" onClick={() => showOnScreen(`note-${t}`)}><span>{NOTES[t]}</span></button>);
}

export const isLowConfidence = (rec: Recommendation) => rec.confidence <= defaultRules.esp.low_confidence.roast_confidence_at_or_below;

export function LowConfidence({ rec }: { rec: Recommendation }) {
  if (!isLowConfidence(rec)) return null;
  return <Banner id="note-guess"><strong>Low confidence.</strong> You guessed the roast level, so expect to adjust more than usual.</Banner>;
}
