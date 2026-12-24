import { defaultRules, type Recommendation } from '../engine';
import { dial, PAPER, ROAST, ruleName, sentence, TAG } from '../app/words';
import type { Data } from '../app/data';
import { dayOf } from '../lib/dates';
import type { Anchor, Bean, Brew, FilterAnchor } from '../storage/types';
import { anchorSource } from './AnchorCard';
import { Sheet } from './Sheet';

// "How this was worked out": every rule behind a recipe, what it did, and how
// well supported it is. again: K's own brew that the recipe is taken from.
export function RecipeDetails({ recipe, rec, bean, data, anchor = null, again, open, onClose, changed = false }: { recipe: 'espresso' | 'filter'; rec: Recommendation; bean: Bean; data: Data; anchor?: Anchor | FilterAnchor | null; again?: Brew; open: boolean; onClose: () => void; changed?: boolean }) {
  const card = rec[recipe];
  const otherPaper = anchor?.kind === 'filter' && anchor.filter_paper !== data.settings.filter_paper;
  const guessed = rec.confidence <= defaultRules.esp.low_confidence.roast_confidence_at_or_below;
  return (
    <Sheet title="How this was worked out" open={open} onClose={onClose}>
      {changed && <p>These rules give a recipe from scratch. The card may differ a little, because it carries on from your last {recipe === 'espresso' ? 'shot' : 'brew'} of this bag.</p>}
      <dl className="facts">
        <div>
          <dt>Starting point</dt>
          <dd>
            {again
              ? `Your own balanced brew of this coffee on ${dayOf(again.timestamp)}`
              : anchor
                ? `Your anchor${otherPaper ? ` for ${PAPER[anchor.filter_paper]}` : ''}, ${dial(anchor.setting)} (${anchorSource(anchor, data)}${anchor.context.rpm === null ? '' : `, at ${anchor.context.rpm} RPM`})`
                : `Default setting ${dial(card.anchor_setting)}, not calibrated to your grinder`}
            {/* A filter anchor is first taken back to a plain V60 and a medium roast. */}
            {!again && anchor?.kind === 'filter' && `. The rules below start from ${dial(card.anchor_setting)}, which leaves out what that coffee and your brewer added`}
          </dd>
        </div>
        <div><dt>Roast level</dt><dd>{ROAST[bean.roast_class_resolved]}, {guessed ? 'your guess' : 'printed on the bag'} ({Math.round(rec.confidence * 100)}% sure)</dd></div>
        {recipe === 'espresso' && <div><dt>Age in your climate</dt><dd>{rec.espresso.effective_age_days} days (warm storage ages beans faster; freezer days don't count)</dd></div>}
      </dl>
      <ol className="trace">
        {rec.rule_trace.filter((t) => t.recipe === recipe).map((t) => (
          <li key={t.rule_id}>
            <div><strong>{ruleName(t.rule_id, data.rules)}</strong><span>{sentence(t.effect)}</span></div>
            <span className={`tag ${t.tag}`}>{TAG[t.tag]}</span>
            {t.tag_detail !== t.tag && <small>{t.tag === 'learned' ? t.tag_detail.replace(/^learned: f/, 'F') : t.tag_detail.replaceAll('_', ' ')}</small>}
          </li>
        ))}
      </ol>
      <p className="hint">"Rule of thumb" marks a starting value that nobody has measured on your gear.</p>
    </Sheet>
  );
}
