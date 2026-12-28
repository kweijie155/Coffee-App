import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { beanLook } from '../app/beanLook';
import { useData, useNow, useUndo } from '../app/data';
import { showOnScreen } from '../app/device';
import { buzz } from '../app/feel';
import { recipeFor } from '../app/learning';
import { putOnCounter, usePicks } from '../app/picks';
import { sideBySide } from '../app/recipeCards';
import { isUsed, recipeInUse, usingRecipe, withoutRecipe, withRecipe } from '../app/recipes';
import { bagNames } from '../app/words';
import { recipeQuestion } from '../claude/question';
import { useSearch } from '../claude/search';
import type { FoundRecipe } from '../engine';
import { db } from '../storage/db';
import type { Bean } from '../storage/types';
import { AddRecipe } from '../ui/AddRecipe';
import { Banner, Choice, Page, UndoStrip } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { useGlide } from '../ui/glide';
import { Icon } from '../ui/Icon';
import { isLowConfidence, LowConfidence, Notes } from '../ui/Notes';
import { cardId, RecipeCard } from '../ui/RecipeCard';
import { Pages } from '../ui/Scenes';
import { Sheet } from '../ui/Sheet';

// The recipes for one coffee: the app's own, and the ones K added from elsewhere,
// each worked out for K's gear. K picks which one Dial in shows.
export function Recipes() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const { mode, pick } = usePicks(id);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const [undo, setUndo] = useUndo();
  const bag = data.bags.find((b) => b.id === id);
  const bean = bag && data.beans.get(bag.bean_id);

  // Always in the same order, so nothing moves under K's finger.
  const cards = useMemo(() => {
    if (!bag || !bean) return [];
    const found = (bean.recipes ?? []).filter((r) => r.kind === mode).sort((a, b) => a.added_at.localeCompare(b.added_at));
    return [null, ...found].map((recipe) => ({ recipe, view: sideBySide(recipe, data.log, bag, bean, now, mode) }));
  }, [data.log, bag, bean, now, mode]);

  const searchKey = `${bean?.id} ${mode}`;
  const search = useSearch(searchKey); // it goes on while the panel is closed
  const list = useRef<HTMLDivElement>(null);
  const glide = useGlide(list, cards);

  // The first of the new ones comes into view, once it is there.
  const first = added.find((r) => cards.some(({ recipe }) => recipe?.id === r));
  useEffect(() => { if (first) showOnScreen(`recipe-${first}`); }, [first]);

  if (!bag || !bean) return <Navigate to="/bags" replace />;
  const { coffee } = bagNames(bean, data.roasters);
  const question = recipeQuestion({ kind: mode, bean, roaster: data.roasters.find((r) => r.id === bean.roaster_id)?.name ?? '', settings: data.settings, rules: data.rules });
  const look = beanLook(bean, bag.status);
  const { rec } = recipeFor(data.log, bag, bean, now);
  const inUse = recipeInUse(bean, mode);
  const [own, ...others] = cards;

  const use = (recipe: FoundRecipe | null) => {
    buzz();
    void db.beans.put(usingRecipe(bean, mode, recipe?.id ?? null));
  };
  function remove(recipe: FoundRecipe) {
    glide(document.getElementById(cardId(recipe)));
    void db.beans.put(withoutRecipe(bean!, recipe.id));
    const wasUsed = inUse?.id === recipe.id;
    setUndo({
      text: 'Recipe removed.',
      run: () => {
        glide();
        setAdded([recipe.id]);
        // Onto the coffee as it is by then
        void db.beans.get(bean!.id).then((b) => b && db.beans.put(withRecipe(b, recipe, wasUsed)));
      },
    });
  }
  function show(recipes: FoundRecipe[]) {
    setAdding(false);
    setAdded(recipes.map((r) => r.id));
    if (!recipes.some((r) => r.kind === mode)) pick({ mode: recipes[0].kind });
  }
  const toDialIn = bag.status !== 'finished' && <button type="button" className="link" onClick={() => { putOnCounter(bag.id, mode); navigate('/'); }}>See it under Dial in</button>;

  return (
    <Page title="Recipes" under={coffee} picture={<CoffeePicture look={look} size="m" fly={`bag:${bag.id}`} />} look={look} back className="recipes-page">
      <Choice label="Recipes for" hideLabel value={mode} onChange={(m) => pick({ mode: m })} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
      <div ref={list} key={mode} className="found-list" data-kind={mode}>
        <RecipeCard recipe={null} view={own.view} used={inUse === null} notes={<Notes tags={[rec[mode].uncalibrated && 'uncalibrated', isLowConfidence(rec) && 'guess']} />} onUse={() => use(null)}>{toDialIn}</RecipeCard>
        {others.map(({ recipe, view }) => (
          <RecipeCard key={cardId(recipe)} recipe={recipe} view={view} used={inUse?.id === recipe!.id} isNew={added.includes(recipe!.id)} onUse={() => use(recipe)} onRemove={isUsed(recipe!.id, data) ? undefined : () => remove(recipe!)}>{toDialIn}</RecipeCard>
        ))}
      </div>
      {others.length === 0 && (
        <section className="empty">
          <Pages />
          <h2>See how others brew it</h2>
          <p>Add a recipe from a roaster or a barista, and the app works out what it becomes on your {mode === 'espresso' ? 'machine and grinder' : 'Switch and grinder'}.</p>
        </section>
      )}
      {rec[mode].uncalibrated && <Banner id="note-uncalibrated"><span><strong>Uncalibrated.</strong> The grind numbers here are starting points, not yet matched to your grinder.</span></Banner>}
      <LowConfidence rec={rec} />
      <div className="action-bar">
        {undo && <UndoStrip undo={undo} onDone={() => setUndo(null)} />}
        <button type="button" className="button primary" data-search={search?.is} onClick={() => setAdding(true)}><Icon name="search" />{{ going: 'Claude is searching', done: 'See what Claude found', failed: 'Find a recipe' }[search?.is ?? 'failed']}</button>
      </div>
      <Sheet title="Find a recipe" open={adding} onClose={() => setAdding(false)}>
        <AddRecipe key={searchKey} bean={bean} question={question} example={exampleOf(own.view.rows)} search={searchKey} onAdded={show} />
      </Sheet>
    </Page>
  );
}

// The app's own recipe in a few words, to show what K can type
const exampleOf = (rows: { name: string; yours: string }[]) => rows.filter((r) => ['Dose', 'Coffee', 'Yield', 'Water', 'Time'].includes(r.name)).map((r) => (r.name === 'Time' ? r.yours : `${r.yours} ${r.name === 'Dose' ? 'in' : r.name === 'Yield' ? 'out' : r.name.toLowerCase()}`)).join(', ');
