import { defaultRules, type Recommendation } from '../engine';
import { ROAST, ruleName, TAG } from '../app/words';
import type { Bean } from '../storage/types';
import { Sheet } from './bits';

// "How this was worked out": every rule behind a recipe, what it did, and how
// well supported it is.
export function RecipeDetails({ recipe, rec, bean, open, onClose, changed }: { recipe: 'espresso' | 'filter'; rec: Recommendation; bean: Bean; open: boolean; onClose: () => void; changed: boolean }) {
  const card = rec[recipe];
  const guessed = rec.confidence <= defaultRules.esp.low_confidence.roast_confidence_at_or_below;
  return (
    <Sheet title="How this was worked out" open={open} onClose={onClose}>
      {changed && <p>These rules give this bag's first recipe. Your shots have moved it on since then; the card shows the settings for the next one.</p>}
      <dl className="facts">
        <div><dt>Starting point</dt><dd>{card.uncalibrated ? `Default setting ${card.anchor_setting}, not calibrated to your grinder` : `Your anchor, ${card.anchor_setting}`}</dd></div>
        <div><dt>Roast level</dt><dd>{ROAST[bean.roast_class_resolved]}, {guessed ? 'your guess' : 'printed on the bag'} ({Math.round(rec.confidence * 100)}% sure)</dd></div>
        {recipe === 'espresso' && <div><dt>Age in your climate</dt><dd>{rec.espresso.effective_age_days} days (warm storage ages beans faster; freezer days don't count)</dd></div>}
      </dl>
      <ol className="trace">
        {rec.rule_trace.filter((t) => t.recipe === recipe).map((t) => (
          <li key={t.rule_id}>
            <div><strong>{ruleName(t.rule_id)}</strong><span>{t.effect}</span></div>
            <span className={`tag ${t.tag}`}>{TAG[t.tag]}</span>
            {t.tag_detail !== t.tag && <small>{t.tag_detail.replaceAll('_', ' ')}</small>}
          </li>
        ))}
      </ol>
      <p className="hint">"Rule of thumb" marks a starting value that nobody has measured on your gear.</p>
    </Sheet>
  );
}
