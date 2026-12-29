# Library, photos of the beans, upkeep and recap: implementation plan

> Carried out by Claude in this session, step by step (superpowers: executing-plans, test-driven-development, verification-before-completion). Steps use checkboxes.

**Goal:** recipes without the Claude API, photos of the beans, and the functions K's app misses next to Vurr, Dialed In and Espresso Metrix, plus a few that none of them has.

**Design:** [2026-12-28-library-upkeep-and-recap-design.md](../specs/2026-12-28-library-upkeep-and-recap-design.md)

**How:** numbers into JSON with a tag, then pure functions with their tests first, then the screens that draw them. No new packages in the app.

**After every task:** `npx tsc --noEmit -p .`, `npx vitest run` in shards, commit, push. K already said yes to publishing this part, in two rounds: tasks 1-6, then 7-13. The animation round after it is not published before K has seen it.

---

## Task 1: the library and what fits a coffee

Files: new `docs/knowledge-bank/data/recipe_library.json`, `src/app/library.ts` + test (not in `src/engine/`: it needs the words of the app and the shape of a read recipe); `src/engine/rules.ts` (`LibraryRecipe`, `LibraryRules`, `Rules.lib`), `src/engine/index.ts`; `LibraryRecipe` in `schemas.json` + `schema.test.ts`; `docs/knowledge-bank/09-sources.md`, knowledge bank README.

```ts
export type Way = 'short' | 'classic' | 'longer' | 'long' | 'fast' | 'steep_first' | 'steep_later' | 'one_pour' | 'two_pours' | 'small_pours'; // tells ideas apart
export type Good = 'sweet' | 'bright' | 'body' | 'clean' | 'quick' | 'milk' | 'two';
export interface About { coffee: string; roaster: string; origin: string | null; roast: RoastClass; process: Process }
export type Why = 'coffee' | 'roaster' | 'origin' | 'roast' | null;
export interface Fitting { recipe: LibraryRecipe; why: Why }
export const aboutCoffee = (bean: Bean, roaster: string): About => ...;
export function ranked(kind: Kind, about: About, rules?: Rules): Fitting[];
export function suggestions(kind: Kind, about: About, rules?: Rules, most = 3): Fitting[]; // the best of each way
export function reason(fitting: Fitting, about: About): string;                          // "For a natural from Ethiopia"
export function matching(all: Fitting[], text: string, good?: Good | null): Fitting[];
export function asRead(fitting: Fitting): ReadRecipe;                                    // by "Matt Winton, five pours"; fit from why
export const isAdded = (bean: Bean, recipe: LibraryRecipe): boolean => ...;
```

- [x] Tests, data: every id once; every recipe has a link, a tag, plausible numbers (`conversion.json` `plausible`) and known roast levels, processes and countries; its pours go up and end at its water; its `way` fits its numbers; written out with `recipeText` and read with `parseRecipes` it is the same recipe; converted for this gear nothing has to be scaled down.
- [x] Tests, ranking: the coffee's own recipe first, then the roaster's, then the same country, then the roast level; a Switch recipe before a cone one when all else is equal; three suggestions are never two of the same idea; every roast level and process gets three for espresso and three for filter.
- [x] Tests, search: barista, roaster, brewer, country, city, roast words, what it is good for; two words must both be there; accents don't matter; nothing typed gives all.
- [x] Write the data from the collected sources, then the functions. Sources into chapter 09.
- [x] Commit "A library of published recipes, and which ones fit a coffee".

## Task 2: Recipes screen and "Find a recipe"

Files: `src/screens/Recipes.tsx`, `src/ui/AddRecipe.tsx` (now `FindRecipe.tsx` for the sheet, `LibraryRows.tsx` for the rows, `PourPicture.tsx` for how the water goes in), `src/claude/question.ts` -> `src/app/questions.ts`, `src/recipes.css`, `src/lib/sites.ts` (`siteOf`, `webSearch`).

- [x] Tests: `isAdded` (task 1) knows a recipe that was added from the library; `webSearch` puts the coffee, the roaster and the way of brewing in the address, or what K typed.
- [x] On the screen: "Other ways to brew it", three rows with a plus. Adding one brings its card into view, with Undo.
- [x] The sheet: search field, chips, list, then "Not here?" with the web, the paste box and the question for a chat app. Nothing found for espresso: how many there are for filter, and the other way round.
- [x] Look at it in light and dark, 402 and 320 px, large text. Commit.

## Task 3: Claude no longer searches

Files gone: `src/claude/search.ts` + test, `src/ui/Searching.tsx`, `Pages` in `src/ui/Scenes.tsx`, their styles. Changed: `src/claude/stream.ts`, `helper.ts`, `helper/src/index.ts`, their tests, `ClaudeSetup.tsx`, `Settings.tsx`, `helper/README.md`, `CLAUDE.md`, `README.md`, `SPEC.md`, chapters 07, 08 and 09, knowledge bank `README.md`.

- [x] Tests first: the helper gives Claude no tools, whatever the app sends; the answer is read without searches in it.
- [x] Take the code out, then `npx tsc`, the suite, and a search for what is left over (`grep -rn "search" src helper`).
- [x] Documents. Commit "Recipes no longer need Claude".

## Task 4: the camera opens straight away

Files: new `src/ui/PickPhoto.tsx` (`TakePhoto`, `ChoosePhoto`), `src/ui/PhotoCard.tsx`, `src/screens/Coffee.tsx`.

- [x] Two buttons in the form, on the page of a coffee and in the photo sheet. `capture="environment"` only on the first.
- [x] In the browser: both take the made-up bag, the same photo twice works, screen readers get two names.
- [x] Commit.

## Task 5: how dark the beans are

Files: new `src/reader/beans.ts` + test, `docs/knowledge-bank/data/bean_glossary.json` (`roast_from_photo`), chapters 04 and 08.

```ts
export type BeansSeen = { light: number } | { problem: 'no paper' | 'no beans' | 'too dark' };
export function beansIn(rgba: ArrayLike<number>, width: number, height: number): BeansSeen; // light: CIE L*, the paper is white
export function roastFromBeans(light: number, rules?: Rules): 'light' | 'medium' | 'medium_dark' | 'dark';
```

- [x] Tests with drawn piles: the four levels; the same pile under white, yellow and dim light within 1.5 L*; shine and gaps between beans change little; no paper, no beans, a bag instead of beans, green beans.
- [x] Real photos under a free licence, if they can be had: does it find beans and paper.
- [x] Commit.

## Task 6: the photo of the beans

Files: `src/storage/types.ts`, `db.ts`, `photos.ts`, `backup.ts`, `export-schema.json`, `src/config.ts` (version 6), `src/reader/photo.ts` (`keepBeans`), `src/app/photo.ts`, `src/app/lightToDark.ts` + test, `src/ui/BeansDish.tsx`, `BeansSheet.tsx`, `BeansGuess.tsx`, `src/screens/Coffee.tsx`, `BagForm.tsx`.

- [x] Tests: stored, replaced, removed; out and in with a backup; a version 5 file reads; the row from light to dark with printed and guessed levels.
- [x] The dish on the coffee's page, its sheet with the scale and the row; "Not on the bag? Take a photo of the beans" in the form.
- [x] Commit.
- [x] Full checks for round one, pull request, merge, live check.
- [x] K's correction: "By photo I meant the bag of beans". A camera button for a new bag on Beans, in the list of coffees and on the empty screens (`src/ui/AddBag.tsx`, `src/app/handover.ts` + test); the dish of loose beans only where K has such a photo.

## Task 7: upkeep

Files: new `docs/knowledge-bank/data/maintenance.json`, `src/app/upkeep.ts` + test, `src/screens/Upkeep.tsx`, `src/ui/UpkeepNote.tsx`; chapter 12, `learning.ts` (`shotWeights` looks at which job), `Settings.tsx`, `DialIn.tsx`.

```ts
export interface Job { id: string; name: string; on: 'machine' | 'grinder' | 'water'; days: number | null; steps: string[]; why: string; after: 'maintenance' | 'burrs' | 'water_profile' | null; tag: string; source: string }
export interface JobState { job: Job; every: number | null; used: number; lastDone: string | null; due: boolean; share: number }
export function upkeep(data: LogData, now: Date): JobState[];
export function totals(data: LogData): { shots: number; brews: number; ground_g: number; since: string | null };
export function dueNow(states: JobState[], laterUntil: string | null, today: string): JobState | null;
```

- [x] Tests: days of use, not days; machine days are days with a shot, grinder days with anything; counts from `since` when never done; the old `maintenance` event counts for both machine jobs it stood for; K's own interval and switched off; only the most overdue one is offered; "Later" holds until tomorrow.
- [x] Screen, reminder, the questions before burrs and detergent as in Settings. Commit.

## Task 8: what if

Files: `src/engine/learn.ts` (`timeAt`) + test, `src/ui/GrindDial.tsx`, `DialIn.tsx`.

```ts
export function timeAt(shot: TimedShot, setting: number, yield_g: number, b: number, rules?: Rules): number; // seconds from lever up
```

- [x] Tests: the same setting gives the same time; finer is slower by the factor the grinder has; more in the cup takes longer the way the time window does; it undoes `stepsToTarget`.
- [x] The line beside the ring. Commit.

## Task 9: how much is left, and when to buy

Files: `espresso_rules.json` (`supply`), new `src/app/supply.ts` + test, `BagCard.tsx`, `Coffee.tsx`, `Beans.tsx`, `collection.ts` (chips "At its best", "Resting", "Nearly empty").

- [x] Tests: grams left from shots and brews of that bag; cups by K's usual dose; the last day at the pace of two weeks; the day the next bag has to be roasted; frozen bags don't run out; no weight, no answer; used more than the bag held.
- [x] Commit.

## Task 10: compare and share

Files: new `src/app/compareTwo.ts` + test, `src/ui/Compare.tsx`, `src/ui/ShareButton.tsx`, `src/app/share.ts` + test, `ShotDetails.tsx`, `BrewDetails.tsx`, `RecipeCard.tsx`, `Ticket.tsx`.

- [x] Tests: rows, differences and their words; more than one change says so; the balanced one is the first choice, else the one before; a shot as text reads back with `parseRecipes`.
- [x] Commit.

## Task 11: the month and what the log says

Files: new `src/app/recap.ts`, `src/app/insights.ts` + tests, `espresso_rules.json` (`insights`), `src/screens/Month.tsx`, `src/ui/Poster.tsx`, `src/app/picture.ts`, `History.tsx`.

- [x] Tests: cups, days, the longest run also across the night, grams, balanced share, the hour, the coffee of the month, an empty month, the first and last day; findings only with enough shots.
- [x] The poster is one list of marks (`src/app/poster.ts`), drawn by the screen as SVG and by a canvas for the picture. An SVG can't be used as the picture itself: it can't load the app's font there. Commit.

## Task 12: where they grew

Files: new `src/app/places.ts` + test, `src/app/worldDots.ts` (made once from Natural Earth, public domain), `src/screens/Places.tsx`, `Beans.tsx`.

- [x] Tests: every country in the glossary has a place on the map; blends and unknown origins are counted apart; the names on the map don't cover each other.
- [x] Commit.

## Task 13: the timer hears the pump

Files: new `src/app/pump.ts` + test, `src/app/listen.ts`, `gear.json` (`machine.pump_sound`), `src/screens/Timer.tsx`, `src/ui/Hearing.tsx`.

```ts
export interface Heard { what: 'on' | 'off' | 'lost'; at: number }
export function pumpEar(sampleRate: number, strokes: number): { hear(samples: Float32Array, end: number): Heard | null; bars: number[]; ready: boolean };
```

- [x] Tests with made-up sound: on and off within 0.3 s; quiet and loud rooms; a voice, a grinder, music and running water don't start it; a short burst is dropped; a pump that was already running.
- [x] Real recordings of rooms, water, dishes and voices: nothing but a pump may start it.
- [x] In the browser with a sound file as the microphone. Commit.

## Task 14: checks, documents, publish

- [x] All tests, golden cases, types, build. All new screens: light, dark, 320 px, 200% text, Reduce Motion, contrast. Update from the live version, backup, offline.
- [x] SPEC, README, CLAUDE.md, knowledge bank README, pictures. Pull request, merge, live check, summary for K with sources.
