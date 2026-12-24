import { useDeferredValue, useMemo, useState } from 'react';
import { addRecipes } from '../app/recipes';
import { useSaving } from '../app/saving';
import { unbroken } from '../app/words';
import { isQuestion } from '../claude/question';
import type { FoundRecipe } from '../engine';
import { parseRecipes } from '../parser/recipe';
import { db } from '../storage/db';
import type { Bean } from '../storage/types';
import { AskClaude } from './AskClaude';
import { Field, NotSaved } from './bits';
import { PasteBox } from './PasteBox';
import { ReadRecipes } from './ReadRecipes';

// Reads the recipes in a text while K types or pastes it, and adds them to a coffee.
export function AddRecipe({ bean, question, example, onAdded }: { bean: Bean; question: string; example: string; onAdded: (recipes: FoundRecipe[]) => void }) {
  const [text, setText] = useState('');
  const [by, setBy] = useState('');
  const [had, setHad] = useState(''); // a text whose recipes this coffee has already
  const { saving, failed, save } = useSaving();
  const later = useDeferredValue(text);
  const read = useMemo(() => parseRecipes(later), [later]);
  const nameless = read.some((r) => !r.by);
  const many = read.length > 1;

  async function add() {
    // What stands in the box now, also when the list below it is a moment behind
    const { bean: next, added } = addRecipes(bean, parseRecipes(text).map((r) => (r.by ? r : { ...r, by: by.trim() })), new Date());
    if (added.length === 0) return setHad(text);
    if (await save(() => db.beans.put(next)) !== null) onAdded(added);
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <AskClaude question={question} there="Send it there. When the whole answer is in, copy it and come back.">
        <PasteBox
          label="Answer, or any recipe" value={text} onChange={setText}
          hint={text.trim() && read.length === 0 ? 'No recipe in this yet. The app looks for grams, a time, a temperature or a grinder setting.' : unbroken(`From a website, a video or your own notes, in any words. For example: ${example}.`)}
          error={had && had === text ? `This coffee has ${many ? 'these recipes' : 'this recipe'} already.` : undefined}
          refuse={(pasted) => (isQuestion(pasted, question) ? "This is still the question. Copy Claude's answer first." : null)}
        />
      </AskClaude>
      {read.length > 0 && (
        <div className="read-recipes" role="status">
          <p className="hint">{many ? `The app reads ${read.length} recipes:` : 'The app reads:'}</p>
          <ReadRecipes recipes={read} />
        </div>
      )}
      {read.length > 0 && nameless && <Field label="Whose recipe is it?" hint="A roaster, a barista or a site. You can leave it empty.">{(p) => <input {...p} type="text" autoComplete="off" value={by} onChange={(e) => setBy(e.target.value)} />}</Field>}
      {failed && <NotSaved error={failed} />}
      <button type="submit" className="button primary" disabled={saving || read.length === 0}>{many ? `Add ${read.length} recipes` : 'Add recipe'}</button>
    </form>
  );
}
