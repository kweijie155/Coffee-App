import { useDeferredValue, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { addRecipes } from '../app/recipes';
import { useSaving } from '../app/saving';
import { unbroken } from '../app/words';
import { isQuestion } from '../claude/question';
import { dropSearch, recipesIn, startSearch, useSearch, type Search } from '../claude/search';
import { useHelper } from '../claude/useHelper';
import type { FoundRecipe } from '../engine';
import { parseRecipes, type ReadRecipe } from '../parser/recipe';
import { db } from '../storage/db';
import type { Bean } from '../storage/types';
import { AskClaude } from './AskClaude';
import { Field, NotSaved } from './bits';
import { ClaudeTrouble } from './ClaudeTrouble';
import { Icon } from './Icon';
import { PasteBox } from './PasteBox';
import { ReadRecipes } from './ReadRecipes';
import { Searching } from './Searching';

type OnAdded = (recipes: FoundRecipe[]) => void;

// Recipes from elsewhere for a coffee: with one tap when K has a helper, or else by
// way of the Claude app, or out of any text. search: which search this is.
export function AddRecipe({ bean, question, example, search: key, onAdded }: { bean: Bean; question: string; example: string; search: string; onAdded: OnAdded }) {
  const [helper] = useHelper();
  const search = useSearch(key);
  if (search?.is === 'going') return <Searching progress={search.progress} onStop={() => dropSearch(key)} />;
  if (search?.is === 'done') return <Found bean={bean} found={search} onAgain={() => dropSearch(key)} onAdded={(recipes) => { onAdded(recipes); dropSearch(key); }} />;
  if (!helper) return <FromText bean={bean} question={question} example={example} onAdded={onAdded} />;
  return (
    <>
      <div className="search-now">
        {search && <ClaudeTrouble problem={search.problem} />}
        <button type="button" className="button primary" onClick={() => void startSearch(key, helper, question)}><Icon name="search" />{search ? 'Try again' : 'Search with Claude'}</button>
        <p className="hint">Claude looks on the web for recipes for this coffee. It takes a minute or two.</p>
      </div>
      {search ? (
        <details className="by-hand">
          <summary>Ask in the Claude app instead</summary>
          <FromText bean={bean} question={question} example={example} onAdded={onAdded} />
        </details>
      ) : <FromText bean={bean} question={null} example={example} onAdded={onAdded} />}
    </>
  );
}

// What the search came back with
function Found({ bean, found, onAgain, onAdded }: { bean: Bean; found: Extract<Search, { is: 'done' }>; onAgain: () => void; onAdded: OnAdded }) {
  const read = useMemo(() => recipesIn(found), [found]);
  return (
    <Add bean={bean} read={read} recipes={() => read} onAdded={onAdded} says={read.length === 1 ? 'Claude found a recipe:' : `Claude found ${read.length} recipes:`}>
      {read.length === 0 ? (
        <div className="claude-says">
          <strong>Claude found no recipe.</strong>
          <p>{found.text}</p>
        </div>
      ) : (
        <details className="asked">
          <summary>Claude's own words</summary>
          <p>{found.text}</p>
        </details>
      )}
      <button type="button" className="link" onClick={onAgain}>{read.length === 0 ? 'Back' : 'Not these, start over'}</button>
    </Add>
  );
}

// Reads the recipes in a text while K types or pastes it. question: to take to the
// Claude app first.
function FromText({ bean, question, example, onAdded }: { bean: Bean; question: string | null; example: string; onAdded: OnAdded }) {
  const [text, setText] = useState('');
  const later = useDeferredValue(text);
  const read = useMemo(() => parseRecipes(later), [later]);
  const box = (
    <PasteBox
      label={question === null ? 'Or paste any recipe' : 'Answer, or any recipe'} value={text} onChange={setText}
      hint={text.trim() && read.length === 0 ? 'No recipe in this yet. The app looks for grams, a time, a temperature or a grinder setting.' : unbroken(`From a website, a video or your own notes, in any words. For example: ${example}.`)}
      refuse={(pasted) => (question !== null && isQuestion(pasted, question) ? "This is still the question. Copy Claude's answer first." : null)}
    />
  );
  return (
    // Adding goes by what stands in the box now, also when the list is a moment behind.
    <Add
      bean={bean} read={read} recipes={() => parseRecipes(text)} onAdded={onAdded} says={read.length === 1 ? 'The app reads:' : `The app reads ${read.length} recipes:`}
      waits={question === null && !text.trim()} before={question === null ? box : <AskClaude question={question} there="Send it there. When the whole answer is in, copy it and come back.">{box}</AskClaude>}
    >
      {question !== null && <Link className="link" to="/settings/claude">Set this up once, then search with one tap</Link>}
    </Add>
  );
}

interface AddProps {
  bean: Bean;
  read: ReadRecipe[];
  recipes: () => ReadRecipe[]; // to add
  says: string;
  before?: ReactNode;
  waits?: boolean; // no button yet: something else comes first
  onAdded: OnAdded;
  children?: ReactNode;
}
// The recipes the app can read, and the button that adds them
function Add({ bean, read, recipes, says, before, waits = false, onAdded, children }: AddProps) {
  const [by, setBy] = useState('');
  const [had, setHad] = useState<ReadRecipe[] | null>(null); // this coffee has these already
  const { saving, failed, save } = useSaving();
  const many = read.length > 1;

  async function add(e: FormEvent) {
    e.preventDefault();
    const { bean: next, added } = addRecipes(bean, recipes().map((r) => (r.by ? r : { ...r, by: by.trim() })), new Date());
    if (added.length === 0) return setHad(read);
    if (await save(() => db.beans.put(next)) !== null) onAdded(added);
  }
  return (
    <form onSubmit={(e) => void add(e)}>
      {before}
      {read.length > 0 && (
        <div className="read-recipes" role="status">
          <p className="hint">{says}</p>
          <ReadRecipes recipes={read} />
        </div>
      )}
      {read.some((r) => !r.by) && <Field label="Whose recipe is it?" hint="A roaster, a barista or a site. You can leave it empty.">{(p) => <input {...p} type="text" autoComplete="off" value={by} onChange={(e) => setBy(e.target.value)} />}</Field>}
      {had === read && <p className="error-text" role="alert">This coffee has {many ? 'these recipes' : 'this recipe'} already.</p>}
      {failed && <NotSaved error={failed} />}
      {!waits && (before || read.length > 0) && <button type="submit" className="button primary" disabled={saving || read.length === 0}>{many ? `Add ${read.length} recipes` : 'Add recipe'}</button>}
      {children}
    </form>
  );
}
