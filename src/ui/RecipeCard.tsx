import { useRef, type CSSProperties, type ReactNode } from 'react';
import type { RecipeView } from '../app/recipeCards';
import { clock, sentence } from '../app/words';
import { recipeName, type FoundRecipe } from '../engine';
import { siteOf } from '../lib/sites';
import { Icon, type IconName } from './Icon';
import { RecipePicture } from './RecipePicture';
import { Scales } from './Scales';
import { useSeen } from './seen';
import { ShareButton } from './ShareButton';

const FIT: Record<NonNullable<FoundRecipe['fit']>, string> = { this_coffee: 'For this coffee', this_roaster: 'For this roaster\'s coffees', similar_coffee: 'For a similar coffee', method: 'For any coffee' };
const POURS = { theirs: 'Their pours on your Switch', own: 'The app\'s own pours' };
export const cardId = (recipe: FoundRecipe | null) => `recipe-${recipe?.id ?? 'own'}`;

// From when Claude searched for recipes: it named a page that it never came across, or none.
const unseen = (url: string | null) => (url ? `${siteOf(url)} didn't come up in the search, so check the numbers there.` : 'Claude names no page for it, so be careful with the numbers.');

const Fold = ({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) => <details className="fold"><summary><Icon name={icon} />{title}</summary>{children}</details>;

// One recipe for a coffee. The app's own (recipe is null) with its numbers, one
// from elsewhere with theirs beside what they become on K's gear. notes: beside the
// app's own grind. share: its text, for somebody else. children: beside the button of
// the one in use.
export function RecipeCard({ recipe, view, used, isNew = false, notes, share, onUse, onRemove, children }: { recipe: FoundRecipe | null; view: RecipeView; used: boolean; isNew?: boolean; notes?: ReactNode; share: () => string; onUse: () => void; onRemove?: () => void; children?: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box);
  const id = cardId(recipe);
  const title = recipe ? recipeName(recipe) : 'The app\'s own recipe';
  return (
    <article ref={box} id={id} tabIndex={-1} className={['card', 'found', seen && 'seen', isNew && 'is-new'].filter(Boolean).join(' ')} data-used={used || undefined} aria-labelledby={`${id}-name`}>
      <header className="found-head">
        {!recipe && <RecipePicture made={view.pictures.yours} />}
        <div>
          <h2 id={`${id}-name`}>{title}</h2>
          {view.method && <p className="hint">{view.method}</p>}
          {recipe?.fit && <p className="fits" data-fit={recipe.fit}><Icon name={recipe.fit === 'this_coffee' ? 'bags' : 'bean'} />{FIT[recipe.fit]}</p>}
          {recipe?.why && <p className="hint">{sentence(recipe.why)}</p>}
          {recipe?.page_seen === false && <p className="hint caution">{unseen(recipe.url)}</p>}
        </div>
      </header>
      {recipe ? <Sides view={view} title={title} /> : (
        <dl className="own-values">
          {view.rows.map((r) => <div key={r.name}><dt><Icon name={r.icon} /><span className="visually-hidden">{r.name}</span></dt><dd>{sentence(r.yours)}{r.name === 'Grinder' && notes}</dd></div>)}
        </dl>
      )}
      {view.dial && <Scales view={view.dial} />}
      {(view.why.length > 0 || view.steps.length > 0 || recipe?.notes) && (
        <div className="folds">
          {view.why.length > 0 && <Fold icon="book" title="Why yours differs"><ul className="reasons">{view.why.map((w) => <li key={w}>{sentence(w)}</li>)}</ul></Fold>}
          {view.steps.length > 0 && (
            <Fold icon="kettle" title={view.pours ? POURS[view.pours] : 'The pours'}>
              <ol className="steps">{view.steps.map((s) => <li key={s.at_s}><span className="step-time">{clock(s.at_s)}</span><span>{sentence(s.say)}</span></li>)}</ol>
            </Fold>
          )}
          {recipe?.notes && <Fold icon="note" title="Their notes"><p>{sentence(recipe.notes)}</p></Fold>}
        </div>
      )}
      {recipe?.url && <a className="link page-link" href={recipe.url} target="_blank" rel="noreferrer noopener"><Icon name="link" /><span>{siteOf(recipe.url)}</span></a>}
      <div className="found-foot">
        <label className="use">
          <input type="radio" name="recipe" checked={used} onChange={onUse} aria-labelledby={`${id}-use ${id}-name`} />
          <span id={`${id}-use`}><svg viewBox="0 0 26 26" aria-hidden="true"><path d="m7 13.5 4.2 4.2L19 9" pathLength="1" /></svg>{used ? 'In use' : 'Use this recipe'}</span>
        </label>
        {used && children}
        <ShareButton small text={share} what={title} />
        {onRemove && <button type="button" className="icon-button" aria-label={`Remove ${title}`} onClick={onRemove}><Icon name="remove" /></button>}
      </div>
    </article>
  );
}

// Roles, because a table that is laid out as a grid is no table to an iPhone any more.
function Sides({ view: { pictures, rows, dial }, title }: { view: RecipeView; title: string }) {
  const theirs = ({ name, theirs: said }: RecipeView['rows'][number]) => {
    if (said === null) return <><span aria-hidden="true">-</span><span className="visually-hidden">Not given</span></>;
    // Their grinder stands under the table, over its scale.
    if (name === 'Grinder' && dial) return <><span className="visually-hidden">{dial.grinder}, </span>{dial.theirs}</>;
    return sentence(said);
  };
  return (
    <div className="sides" role="table" aria-label={`${title}: theirs and yours`}>
      <div role="row" className="sides-head">
        <span role="cell" />
        <span role="columnheader"><RecipePicture made={pictures.theirs!} />Theirs</span>
        <span role="columnheader"><RecipePicture made={pictures.yours} />Yours</span>
      </div>
      {rows.map((r, i) => (
        <div role="row" key={r.name} data-same={r.same || undefined} style={{ '--nth': i } as CSSProperties}>
          <span role="rowheader"><Icon name={r.icon} />{r.name}</span>
          <span role="cell">{theirs(r)}</span>
          <span role="cell" className="side-yours"><strong>{sentence(r.yours)}</strong></span>
        </div>
      ))}
    </div>
  );
}
