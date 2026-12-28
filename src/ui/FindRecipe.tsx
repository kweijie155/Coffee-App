import { useDeferredValue, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { GOOD, matching, type About, type Fitting } from '../app/library';
import { isQuestion } from '../app/questions';
import { addRecipes } from '../app/recipes';
import { useSaving } from '../app/saving';
import { unbroken } from '../app/words';
import type { FoundRecipe, Good } from '../engine';
import { webSearch } from '../lib/sites';
import { parseRecipes } from '../parser/recipe';
import { db } from '../storage/db';
import type { Bean } from '../storage/types';
import { Field, NotSaved, SearchField } from './bits';
import { Icon } from './Icon';
import { LibraryRows } from './LibraryRows';
import { PasteBox } from './PasteBox';
import { ReadRecipes } from './ReadRecipes';

const FIRST = 6; // rows, until K asks for all of them

type Kind = FoundRecipe['kind'];
interface Props {
  bean: Bean;
  kind: Kind;
  about: About;
  recipes: Record<Kind, Fitting[]>; // the whole library, the best ones for this coffee first
  question: string; // for a chat app
  example: string;
  onKind: (kind: Kind) => void;
  onAdd: (fitting: Fitting) => void;
  onAdded: (recipes: FoundRecipe[]) => void;
}

// The recipes that come with the app, to look through. For one that isn't there, the
// app helps K to get it from the web or from a chat app, and reads what K brings back.
export function FindRecipe({ bean, kind, about, recipes, question, example, onKind, onAdd, onAdded }: Props) {
  const [text, setText] = useState('');
  const [wanted, setGood] = useState<Good | null>(null);
  const [every, setEvery] = useState(false);
  const [bring, setBring] = useState<'web' | 'chat' | 'text' | null>(null); // how K gets one that isn't here
  const goods = (Object.keys(GOOD) as Good[]).filter((g) => recipes[kind].some((f) => f.recipe.good.includes(g)));
  const good = goods.find((g) => g === wanted) ?? null;
  const found = matching(recipes[kind], text, good);
  const other = kind === 'espresso' ? 'filter' : 'espresso';
  const there = text.trim() && found.length === 0 ? matching(recipes[other], text).length : 0;
  const looks = text.trim() !== '' || good !== null;
  const shown = every || looks ? found : found.slice(0, FIRST);

  if (bring) return <Bring from={bring} bean={bean} question={question} example={example} onBack={() => setBring(null)} onAdded={onAdded} />;
  return (
    <div className="find-recipe">
      <div className="find">
        <SearchField label="Search the recipes" placeholder="Barista, roaster, brewer, country" value={text} onChange={setText} />
        <div className="chip-row">
          {goods.map((g) => <button key={g} type="button" aria-pressed={g === good} onClick={() => setGood(g === good ? null : g)}>{GOOD[g]}</button>)}
        </div>
      </div>
      <p className={found.length > 0 && looks ? 'visually-hidden' : 'hint'} role="status">
        {found.length === 0 ? `No ${kind} recipe like that in the app.` : looks ? `${found.length} recipe${found.length === 1 ? '' : 's'}` : 'The ones that suit this coffee best come first.'}
      </p>
      {there > 0 && <button type="button" className="button" onClick={() => onKind(other)}><Icon name={other} />See {there} for {other}</button>}
      {shown.length > 0 && <LibraryRows rows={shown} bean={bean} about={about} onAdd={onAdd} />}
      {shown.length < found.length && <button type="button" className="button" onClick={() => setEvery(true)}>Show all {found.length}</button>}
      <section className="elsewhere" aria-labelledby="elsewhere">
        <h3 id="elsewhere">Not here?</h3>
        <a className="recipe-row" href={webSearch({ kind, roaster: about.roaster, coffee: about.coffee, country: about.origin, typed: text })} target="_blank" rel="noreferrer noopener" onClick={() => setBring('web')}>
          <Icon name="globe" /><strong>Search the web</strong><span>{text.trim() ? `For "${text.trim()}", in your browser` : 'For this coffee, in your browser'}</span><Icon name="link" />
        </a>
        <button type="button" className="recipe-row" onClick={() => setBring('text')}><Icon name="paste" /><strong>Paste a recipe</strong><span>From a page, a video or your own notes</span><Icon name="next" /></button>
        <button type="button" className="recipe-row" onClick={() => setBring('chat')}><Icon name="chat" /><strong>Ask a chat app</strong><span>The app writes the question for you</span><Icon name="next" /></button>
      </section>
    </div>
  );
}

const BRING = {
  web: 'Found one? Copy the part with the grams and the time, and paste it here.',
  text: null,
  chat: 'Copy the question into Claude, ChatGPT or another chat app. When the answer is in, copy it and come back.',
};

// A recipe from outside the app, as text. The app reads it while K types or pastes.
function Bring({ from, bean, question, example, onBack, onAdded }: { from: keyof typeof BRING; bean: Bean; question: string; example: string; onBack: () => void; onAdded: Props['onAdded'] }) {
  const [text, setText] = useState('');
  const [by, setBy] = useState('');
  const [had, setHad] = useState<string | null>(null); // this coffee has what this text says already
  const { saving, failed, save } = useSaving();
  const later = useDeferredValue(text);
  const read = useMemo(() => parseRecipes(later), [later]);
  const many = read.length > 1;

  async function add(e: FormEvent) {
    e.preventDefault();
    // It goes by what stands in the box now, also when the list is a moment behind.
    const { bean: next, added } = addRecipes(bean, parseRecipes(text).map((r) => (r.by ? r : { ...r, by: by.trim() })), new Date());
    if (added.length === 0) return setHad(text);
    if (await save(() => db.beans.put(next)) !== null) onAdded(added);
  }
  return (
    <form className="find-recipe" onSubmit={(e) => void add(e)}>
      <button type="button" className="link back-link" onClick={onBack}><Icon name="back" />Back to the list</button>
      {BRING[from] && <p>{BRING[from]}</p>}
      {from === 'chat' && <Question text={question} />}
      <PasteBox
        label="The recipe" value={text} onChange={setText}
        hint={text.trim() && read.length === 0 ? 'No recipe in this yet. The app looks for grams, a time, a temperature or a grinder setting.' : unbroken(`In any words. For example: ${example}.`)}
        refuse={(pasted) => (isQuestion(pasted, question) ? 'This is still the question. Copy the answer first.' : null)}
      />
      {read.length > 0 && (
        <div className="read-recipes" role="status">
          <p className="hint">{many ? `The app reads ${read.length} recipes:` : 'The app reads:'}</p>
          <ReadRecipes recipes={read} />
        </div>
      )}
      {read.some((r) => !r.by) && <Field label="Whose recipe is it?" hint="A roaster, a barista or a site. You can leave it empty.">{(p) => <input {...p} type="text" autoComplete="off" value={by} onChange={(e) => setBy(e.target.value)} />}</Field>}
      {had === text && <p className="error-text" role="alert">This coffee has {many ? 'these recipes' : 'this recipe'} already.</p>}
      {failed && <NotSaved error={failed} />}
      <button type="submit" className="button primary" disabled={saving || read.length === 0}>{many ? `Add ${read.length} recipes` : 'Add recipe'}</button>
    </form>
  );
}

function Question({ text }: { text: string }) {
  const [copied, setCopied] = useState<boolean | null>(null); // null: not yet
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  const says: ReactNode = copied === false && 'The question couldn\'t be copied. Open it here, and copy it by hand.';
  return (
    <div className="the-question">
      <button type="button" className="button" onClick={() => void copy()}><Icon name={copied ? 'check' : 'copy'} /><span role="status">{copied ? 'Copied' : 'Copy the question'}</span></button>
      {says && <p className="hint">{says}</p>}
      <details className="asked"><summary>See the question</summary><p>{text}</p></details>
    </div>
  );
}
