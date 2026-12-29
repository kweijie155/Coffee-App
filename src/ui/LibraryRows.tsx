import { asRead, isAdded, reason, WAY, type About, type Fitting } from '../app/library';
import { cupOf } from '../app/recipeCards';
import { sentence } from '../app/words';
import { pyRound } from '../engine';
import { recipeLine } from '../parser/recipeText';
import type { Bean } from '../storage/types';
import { Icon } from './Icon';
import { PourPicture } from './PourPicture';
import { RecipePicture } from './RecipePicture';
import { onSight } from './seen';

interface Props { rows: Fitting[]; bean: Bean; about: About; onAdd: (fitting: Fitting) => void }

// Recipes that come with the app. One tap adds one to the coffee, and its card then
// shows what it becomes on K's gear.
export const LibraryRows = ({ rows, bean, about, onAdd }: Props) => (
  <ul className="library">
    {rows.map((fitting) => {
      const { recipe } = fitting;
      const read = asRead(fitting);
      const has = isAdded(bean, recipe);
      const ratio = recipe.ratio ?? recipe.out_g! / recipe.dose_g!;
      return (
        <li key={recipe.id} ref={onSight}>
          <button type="button" className="idea" disabled={has} onClick={() => onAdd(fitting)}>
            <span className="idea-picture" aria-hidden="true">{recipe.kind === 'espresso' ? <RecipePicture made={cupOf(ratio)} /> : <PourPicture recipe={recipe} />}1:{pyRound(ratio, 1)}</span>
            <span className="idea-words">
              <strong><span className="visually-hidden">{has ? 'Added: ' : 'Add '}</span>{read.by}</strong>
              <span>{WAY[recipe.way]}: {sentence(recipeLine(read))}</span>
              <small>{reason(fitting, about)}. {read.why}</small>
            </span>
            <span className="idea-add"><Icon name={has ? 'check' : 'more'} /></span>
          </button>
        </li>
      );
    })}
  </ul>
);
