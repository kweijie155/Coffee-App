# Photo of the bag, and recipes from elsewhere: plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every logic change starts with a failing test (superpowers:test-driven-development). What is only drawn or moves is checked in the browser.

**Goal:** A photo of the bag fills in the form, and a recipe from the roaster or from the web becomes one for K's 064S, TCA and Switch.

**Architecture:** Everything from outside (photo, website, Claude) arrives as plain text and goes through two pure parsers, `label.ts` and `recipe.ts`. `convert.ts` turns a parsed recipe into something the engine already understands: a source for `espresso()`, and an extra entry in `rules.fil.recipes` for filter. So limits, anchors, feedback and the timer stay as they are. Reading a photo and asking Claude are separate folders that nothing else depends on.

**Tech Stack:** What the app has (React 19, TypeScript, Vite, Vitest, Dexie), plus `onnxruntime-web` and `esearch-ocr` for reading photos on the phone. The optional helper: a Cloudflare Worker with `@anthropic-ai/sdk`.

**Design:** `docs/superpowers/specs/2026-12-23-photo-and-recipes-design.md`

---

## Files

| File | New or changed | Job |
|---|---|---|
| `docs/knowledge-bank/data/bean_glossary.json` | changed | More label words, words for roasters |
| `docs/knowledge-bank/data/conversion.json` | new | Every number the conversion uses, with tag and source |
| `docs/knowledge-bank/data/filter_rules.json` | changed | Times for the pours of Hoffmann's one-cup V60 |
| `src/parser/label.ts` | changed | Roaster, coffee, region, producer; more forms of what it reads today |
| `src/parser/recipe.ts` | new | Text to recipes |
| `src/reader/lines.ts`, `tidy.ts` | new | Recognised pieces to lines; look-alike letters |
| `src/reader/files.ts`, `worker.ts`, `reader.ts`, `photo.ts` | new | Download, read, load a photo |
| `public/reader/` | new | The two models, their letters and licence |
| `src/engine/convert.ts` | new | A recipe to K's gear |
| `src/engine/{rules,espresso,filter,feedback,recommend,types}.ts` | changed | Take a recipe from elsewhere |
| `src/app/{learning,filterLearning,plan,compare,brewSteps,data,actions,shotDraft}.ts(x)` | changed | One log per recipe; the timer with the valve open |
| `src/app/recipes.ts` | new | The recipes of a coffee: add, use, remove |
| `src/storage/{types,backup}.ts`, `export-schema.json`, `src/config.ts` | changed | Recipes in the store and in the backup |
| `src/claude/{question,stream,helper}.ts` | new | What to ask, the answer as it comes in, the helper |
| `src/screens/Recipes.tsx`, `src/ui/{PhotoCard,Scales,AskClaude,RecipeCard}.tsx`, `src/photo.css`, `src/recipes.css` | new | The new screens |
| `src/screens/{BagForm,Bags,Today,BrewTimer,BrewDetails,ShotDetails,Settings}.tsx` | changed | Use them |
| `helper/` | new | The Cloudflare Worker |

## Task 1: The label parser reads more

- [x] **Test first**, added to `src/parser/label.test.ts`:

```ts
describe('names and places', () => {
  it('reads labelled names', () => {
    const { fields } = read('Roaster: Paper Boat Roasters\nCoffee: Kochere\nCountry: Ethiopia\nRegion: Yirgacheffe\nProducer: Dumerso station');
    expect(fields.roaster?.value).toBe('Paper Boat Roasters');
    expect(fields.coffee_name?.value).toBe('Kochere');
    expect(fields.region?.value).toBe('Yirgacheffe');
    expect(fields.producer?.value).toBe('Dumerso station');
    expect(fields.origin?.value).toBe('Ethiopia');
  });
  it('knows a roaster by its words', () => expect(read('PAPER BOAT ROASTERS\nKochere\nWashed').fields.roaster?.value).toBe('Paper Boat Roasters'));
  it('does not take "specialty coffee" for a roaster', () => expect(read('Specialty Coffee\nWashed').fields.roaster).toBeUndefined());
  it('reads the region beside the country', () => expect(read('Huila, Colombia').fields.region?.value).toBe('Huila'));
});
it('marks what the writer was not sure of', () => expect(read('Process: Washed (?)').fields.process).toMatchObject({ value: 'washed', confidence: 0.4 }));
it('reads coloured honey without a context word', () => expect(read('Yellow honey, Caturra').fields.process?.value).toBe('honey'));
it('reads a roast level that stands alone', () => expect(read('250g - light').fields.roast_class).toMatchObject({ value: 'light', confidence: 0.5 }));
it('takes a lone past date for the roast date, but says so', () => expect(read('Washed\n12.12.2026').fields.roast_date).toMatchObject({ value: '2026-12-12', confidence: 0.5 }));
it('never takes the best before date', () => expect(read('Best before 12.12.2026').fields.roast_date).toBeUndefined());
```

- [x] Run `npx vitest run src/parser/label.test.ts`. Expected: these fail, the rest pass.
- [x] Add to `bean_glossary.json`: `field_labels.{roaster,coffee_name,region,producer}` (words that are also ordinary text, such as "coffee" and "farm", only with a colon), `roaster_words`, `paste_confidence.{alone: 0.5, unsure: 0.4, check_at_or_below: 0.6}`, coloured honeys under `no_context_needed.process`, the Japanese and Chinese forms the trial missed. Then read them in `label.ts`.
- [x] Score the 16 trial photos again (`score.mjs`): no fact lost, more found. Commit.

## Task 2: From pieces of text to lines

- [x] **Test first**, `src/reader/lines.test.ts`, with `piece(text, x, y, height = 30)`:

```ts
it('joins a label and its value on one row', () => expect(text([piece('ORIGIN', 0, 0), piece('Kenya', 300, 4), piece('PROCESS', 0, 50), piece('Washed', 300, 54)])).toBe('ORIGIN: Kenya\nPROCESS: Washed'));
it('reads two recipes side by side one after the other', () =>
  expect(text([piece('FILTER', 0, 0), piece('ESPRESSO', 400, 0), piece('15 g, 250 g', 0, 50), piece('18 g in, 42 g out', 400, 50)])).toBe('FILTER\n15 g, 250 g\nESPRESSO\n18 g in, 42 g out'));
it('straightens a tilted photo first', () => { /* the first case turned by 6 degrees gives the same */ });
it('takes the biggest letters for the name', () => expect(nameOf([line('PAPER BOAT ROASTERS', 30), line('Kochere', 120), line('Washed', 30)])).toBe('Kochere'));
it('joins a name on two lines', () => expect(nameOf([line('FINCA EL', 110), line('MIRADOR', 112), line('Huila, Colombia', 40)])).toBe('Finca El Mirador'));
```

- [x] `src/reader/tidy.test.ts`: `R0AST DATE` becomes `ROAST DATE`, `1750 m.a.s.1.` becomes `1750 m.a.s.l.`, `SL28` and `74110` stay, `Roost level: light` becomes `Roast level: light`.
- [x] Write both. Commit.

## Task 3: The reader

- [x] Copy the two models, the letters, LICENSE and NOTICE to `public/reader/`, with a README that says where they come from and their checksums. A test compares the checksums.
- [x] `vite.config.ts`: a small plugin that serves and emits `reader/runtime-<version>.wasm.gz` out of `node_modules/onnxruntime-web`, and stops Vite from adding the 14.8 MB original.
- [x] `files.ts`: `getFiles(onProgress)` from the Cache API or the network; `reader.ts`: `readPhoto(canvas, onProgress): Promise<Piece[]>`, one worker, ended after a minute without work; memory limit 4096 pages, then 2048.
- [x] Check in the browser with the 16 photos through the built app, and offline the second time. Commit.

## Task 4: The form

- [x] `PhotoCard`: button, photo with frames, progress, "Add the other side", plain messages when it can't start.
- [x] `BagForm`: the text goes in the "Text on the bag" box; fields light up in turn; `Check this` for a confidence at or below `check_at_or_below`.
- [x] Test first in `bagDraft.test.ts`: names and places fill in, never over what K typed. Commit.

## Task 5: Conversion

- [x] `conversion.json`: `grinders` (one entry per grinder: names, unit, V60 range, source), `filter_grind` (`chart_share` 0.5), `grind_words`, `brewers`, `plausible` limits, `total_time_tolerance_s`, `switch_capacity_g`, each with a tag.
- [x] `reference_engine.py`: the same formula, and `golden_cases.json` gets `conversions`, so two separate programs must agree.
- [x] **Test first**, `src/engine/convert.test.ts`:

```ts
it('puts a Comandante setting on the 064S dial', () => expect(onDial('Comandante C40', '24 clicks')).toMatchObject({ grinder: 'Comandante C40', setting: 8.7 }));
it('knows rotations', () => expect(onDial('1Zpresso J-Ultra', '2.2.0')?.setting).toBeCloseTo(6.1, 1));
it('says nothing about a grinder it does not know, or a setting for another drink', () => { expect(onDial('Mystery 3000', '12')).toBeNull(); expect(onDial('Comandante C40', '3 clicks')).toBeNull(); });
it('keeps the ratio, the temperature and the time of an espresso', () =>
  expect(espressoSource({ ...recipe, dose_g: 18, out_g: 42, temp_c: 93, time_s: [28, 32] })).toMatchObject({ ratio: 2.33, temp_c: 93, window_shift_s: 0 }));
it('moves the time by 5 s at most', () => expect(espressoSource({ ...recipe, time_s: [45, 50] }).window_shift_s).toBe(5));
it('grinds finer for a longer shot', () => expect(espressoSource({ ...recipe, time_s: [45, 50] }).grind_steps).toBeLessThan(-1));
it('brews a V60 recipe with the valve open', () => expect(filterRule(v60).steps!.every((s) => s.valve === undefined)).toBe(true));
it('makes a Switch recipe small enough for the closed cone', () => expect(filterRule({ ...sw, dose_g: 20, out_g: 320 })).toMatchObject({ dose_g: 15.5, water_g: 250 }));
```

- [x] Write `convert.ts`. Commit.

## Task 6: The engine takes a recipe from elsewhere

- [x] **Test first**: `espresso()` with a `source` (ratio, dose within the basket, temperature to preset, window, grind steps, one trace line per number with the tag `sourced: <by>`); `filterRecipe()` with a found recipe (temperature, grind halfway, trace tag `heuristic` for the grinder); `normaliseFilterAnchor` takes the same steps out again; `replayFeedback` starts from the recipe's window.
- [x] `learning.ts`, `filterLearning.ts`: one log per recipe; going back to a recipe continues it; other coffees and the preferred ratio don't learn from another recipe's ratio or time.
- [x] Golden cases still pass unchanged. Commit.

## Task 7: The brew timer with the valve open

- [x] **Test first** in `brewSteps.test.ts`: with the valve open the water rises with each pour and has gone down before the next; `served` is what is in the server; the Switch recipe gives exactly the numbers it gives now.
- [x] `brewMoment` returns `water` and `served`; `SwitchDrawing` takes both. Commit.

## Task 8: Storing and backing up

- [x] **Test first**: a backup with recipes comes back the same; one whose brew points to a missing recipe is refused; a version 3 file still opens.
- [x] `SCHEMA_VERSION` 4, `export-schema.json`, `checkLinks`. Commit.

## Task 9: Text to recipes

- [ ] **Test first**, `src/parser/recipe.test.ts`: the answer format from the design; two recipes in one text; `18 g in, 42 g out, 28-32 s, 93 °C`; `15g : 250g, 94C, 3:00`; `1:16, 15 g`; pours that add up ("Pour 60 g" three times) and pours that count on ("to 150 g"); Fahrenheit; a bag label with both recipes; no recipe in `250 g, 1900 masl, 2:1`; half an answer.
- [ ] Write `recipe.ts`. Commit.

## Task 10: The Recipes screen

- [ ] `recipes.ts` test first: add, use, stop using, remove (not when it has shots or brews), the recipe on the bag follows its text.
- [ ] `Recipes.tsx`, `RecipeCard`, `Scales`; a line on Today and on the coffee's page; "Roaster's recipe" in the form shows what was read in it. Commit.

## Task 11: Claude by hand

- [ ] **Test first**: the question holds the coffee, the gear and the format, and nothing else about K; the format in the question is one the parser reads (the test sends the example through `parseRecipes`).
- [ ] `AskClaude` sheet for both questions. Commit.

## Task 12: The helper

- [ ] **Test first** in `helper/`: wrong passcode, wrong origin, too many pictures, too long; the request that goes to Claude; the answer passed on as it comes.
- [ ] Run it in Cloudflare's local tool against a stand-in for Claude, with the app in a browser. Commit.
- [ ] `src/claude/stream.ts` test first: text, search words, pages found, refusal, stopped halfway, error.
- [ ] Settings: address, passcode, Try it, Forget it. Commit.

## Task 13: Documents and checks

- [ ] SPEC.md, README, CLAUDE.md commands, knowledge bank 07, 08, 09 and README, `helper/README.md` for K, step by step.
- [ ] All tests, build, golden, the photos, both themes, 320 px, 200% text, Reduce Motion, offline, an update from the live version with data.
- [ ] Push the branch only. Tell K what changed, and ask before it goes live.
