# A photo fills in the bag, and recipes from elsewhere on K's gear

23 December 2026. Part 2 of K's request. It is built on the branch and shown to K before anything goes live.

Since 28 December 2026 Claude no longer searches for recipes, because K doesn't want the Claude API for that. The app has a library of published recipes instead: see `2026-12-28-library-upkeep-and-recap-design.md`. Reading a bag and carrying a recipe over still work as described here.

## What K asked

> lets explore options of taking / uploading picture of bean bags to fill up the app. Also are we able to have the app search for best recipe for said beans? grinder / espresso machine might be different so there should be a way to convert it. tell me what changed before pushing to live.

Three things, then:

1. A photo of the bag fills in the form.
2. The app finds good recipes for that coffee.
3. A recipe for another grinder, machine or brewer becomes one for K's: Timemore 064S, Rocket Appartamento TCA, Hario Switch 02.

## The options, and what was measured

### Reading the photo

Tried on 16 photos of 8 made-up bags (English, Japanese and Chinese, a table, handwriting; each once well lit and once tilted, dim and blurry). Score: how many of 55 facts the app's own label parser got right from the text.

| Reader | Good photo | Poor photo | First download | Costs |
|---|---|---|---|---|
| tesseract.js, on the phone | 34 | 19 | 4 MB, English only | nothing |
| PaddleOCR v4 mobile, on the phone | 38 | 36 | 18 MB | nothing |
| **PaddleOCR v6 tiny, on the phone** | **46** | **39** | **9.5 MB** | nothing |
| PaddleOCR v6 small, on the phone | 47 | 43 | 30 MB | nothing |
| Claude, through a helper on the internet | not measured, no key here | | none | about 5-7 US cents a photo (estimate) |
| The Claude app, by hand | not measured | | none | K's own Claude plan |
| Safari's own text reader (`TextDetector`) | switched off in Safari | | | |

After the label parser learned from these photos (plan tasks 1 to 4), the tiny model gives 53 on the good and 53 on the poor ones in the built app, none of them wrong. Photos lying on their side or upside down give the same, and a bag that fills only 30% of the picture's width 52. The two facts it never finds are in Japanese katakana, which it can't read.

**Chosen: the tiny model on the phone, first and always.** It is free, needs no account, works offline after the first time, and the photo never leaves the phone. **Claude is the second opinion**, for a label the phone gets wrong: by hand with the Claude app from day one, or with one tap once K has set up a helper.

### Finding recipes

A web page can't search the web or read other sites by itself, and "which of these is the best one for this coffee" needs judgement. So Claude searches. Two ways, with one question and one form of answer:

- **By hand:** the app writes the question and opens Claude. K copies the answer back. Free with K's Claude plan.
- **With the helper:** one tap in the app. About 20-40 US cents a search on the default model (estimate).

A recipe can also be typed or pasted from a website, or printed on the bag. All of them go through the same reader and the same conversion, so conversion works without Claude and without the internet.

### The helper

A key for the Claude API must not be in the app, because anyone can read the app's code (CLAUDE.md). A small program on Cloudflare's free plan keeps the key. K needs an API key and a Cloudflare account, so it is optional. Everything else works without it.

## One form for everything: plain text

Claude could answer in JSON. Plain lines are better here: K can read them and correct them, the same reader handles a bag, a website and Claude, and an answer that is copied only half still works.

A label:

```
Roaster: Paper Boat Roasters
Coffee: Kochere
Country: Ethiopia
Region: Yirgacheffe
Process: Washed
Roast date: 2026-12-12
```

A recipe:

```
Recipe: Filter
By: Paper Boat Roasters
Link: https://example.com/brew-guide
For: this coffee
Why: Their own recipe for this coffee.
Brewer: V60
Coffee: 15 g
Water: 250 g
Temperature: 94 C
Grinder: Comandante C40
Grind: 24 clicks
Time: 2:45-3:15
0:00 Pour to 45 g and swirl
0:45 Pour to 150 g
1:20 Pour to 250 g
```

`src/parser/label.ts` reads the first, and learns to read what it skips today: roaster, coffee, region and producer. `src/parser/recipe.ts` is new and reads the second, and looser text such as "18 g in, 42 g out, 28-32 s, 93 °C" or "15g : 250g, 94C, 3:00".

## A. Photo to form

`BagForm` gets a card at the top: **Photo of the bag**. One button opens the iPhone's own menu (take a photo, or choose some). The photo stays in the card while it is read: a light passes over it, each line of text gets a frame, and the frame lights up when the line has been read. Then the form fills in.

- What was read goes in the "Text on the bag" box, which is today's paste box. K can correct it there and read it again.
- Fields the app isn't sure of are marked **Check this** (confidence at or below `paste_confidence.check_at_or_below`). They are never saved silently: 08 asks for a confirm screen, and the form is it.
- What K typed is never overwritten. That is how the paste box works today.
- "Other side" reads another photo and adds its text.
- The photo is not kept. (Changed in part 3: the first one is kept with the coffee, see [a collection of beans](2026-12-28-beans-and-dial-in-design.md).)

`src/reader/`:

| File | Job |
|---|---|
| `photo.ts` | A chosen file to a canvas of at most 2,000 px, and to a JPEG for Claude. Safari 27 hands over HEIC as it is, so this always goes through a canvas. |
| `files.ts` | Downloads the reader once, shows how far it is, and keeps it for offline use (Cache API). Not in the service worker's list, so nobody downloads 10 MB without asking for it. |
| `worker.ts` | Reads the text, away from the screen, so nothing freezes. |
| `reader.ts` | Starts and ends the worker. |
| `lines.ts` | Pieces of text with their places on the photo, to lines in reading order. In a table on a tilted photo a value can come before its label, so pieces in one row are joined. Also guesses the coffee's name and the roaster from the size of the letters. |
| `tidy.ts` | Letters the reader mixes up ("R0AST DATE"), only where the result is a word from the glossary. |
| `again.ts` | When to look twice: a photo that lies on its side, or print too small to read at this size. |

**iPhone memory.** The runtime asks for up to 4 GB of address space and iPhones often refuse. The worker caps that at 256 MB, and tries 128 MB if the phone says no. Measured here with text found at half size: 92 MB used, 1.4 s a photo, same score as at full size. When it can't start, the app says so and offers the two other ways: copy the text from the photo (Live Text) or ask Claude. No real iPhone was available, so this needs K's first try.

**Rejected:** the official `@paddleocr/paddleocr-js` (11 MB of code with OpenCV inside, and its memory can't be capped easily). Keeping the photo with the bag (space, backups, and no use for it; part 3 found the use, and 1,000 px is small enough).

## B. Recipes from elsewhere

### What is stored

On the coffee, so the next bag has it too, and in the backup:

```ts
interface FoundRecipe {
  id: string;
  kind: 'espresso' | 'filter';
  added_at: string;
  by: string;                 // who says so: "Paper Boat Roasters"
  url: string | null;
  fit: 'this_coffee' | 'this_roaster' | 'similar_coffee' | 'method' | null;
  why: string;
  dose_g: number | null;
  out_g: number | null;       // in the cup for espresso, water for filter
  ratio: number | null;       // only when one of the two isn't given
  temp_c: number | null;
  time_s: [number, number] | null;
  from_first_drip: boolean;
  gear: string;               // machine or brewer, in their words
  grinder: string;
  grind: string;              // "24 clicks", "medium-fine"
  steps: { at_s: number; to_g: number | null; say: string; valve: 'open' | 'closed' | null }[];
  notes: string;
}
// Bean: recipes?: FoundRecipe[]; recipe_in_use?: { espresso?: string; filter?: string }
```

### Conversion

Numbers in a new rule file, `docs/knowledge-bank/data/conversion.json`, each with a tag and its source. `src/engine/convert.ts` turns a `FoundRecipe` into what the engine already understands, and the engine does the rest. So a found recipe goes through the same dose limits, temperature mapping, anchor and trace as the app's own.

**Espresso**

| Theirs | On K's gear | Confidence |
|---|---|---|
| Ratio | Kept, within the ratios the app works with (1:1.5 to 1:3.2) | sourced |
| Dose | Kept when K's basket takes it. Otherwise K's usual dose with their ratio | sourced |
| Temperature | The nearest TCA preset and flush | consensus/heuristic |
| Time | Moves K's time window towards theirs, by 5 s at most (`learning.window_centre`). Counted from the first drip? Then 7 s are added | heuristic |
| Grinder setting | **Not converted.** One click decides an espresso, and zero differs between two grinders of the same model. The grind is K's own anchor, moved for the time by the sensitivity model | heuristic |
| Pressure profile | Can't be copied: the TCA stays at about 9 bar. Said so in a line | sourced |

**Filter**

| Theirs | On K's gear | Confidence |
|---|---|---|
| Pours for a V60 or similar | On the Switch with the valve open all the way: it is a V60 02 then | sourced |
| A recipe for the Switch | Kept, with its valve steps. Scaled down when more than 250 g would stand behind the closed valve | sourced |
| A V60 recipe without its pours | Their dose, water and temperature with the pours of the app's own V60 recipe, valve open | heuristic |
| AeroPress, French press, a Switch recipe without its pours | Their ratio and temperature in the app's own Switch recipe | heuristic |
| Temperature | Kept | sourced |
| Total time | Kept, with 20 s either way when they give one number | heuristic |
| Grinder setting | See below | heuristic |

**The filter grind.** Honest Coffee Guide lists the V60 range of most grinders on one size chart: a Comandante C40 15-25 clicks, K's 064S 3.3-9.3. The place of their setting in their range gives the place in K's. 24 clicks becomes 8.7. K's own anchor moves the result. But the chart is rough: typical V60 settings of seven grinders land anywhere from 6.3 to 10.7 on the 064S. K's own anchor is better evidence for what suits this coffee, and their setting is better evidence for how coarse the method is. So the app starts **halfway between the two** and shows both. With words only ("medium-fine"), the words choose the offset, from the same table the app uses for its own recipes.

### What the engine changes

- `espresso()` takes `source`: ratio, temperature, dose and time in place of the roast level's usual ones. K's own balanced shots still move the grind.
- A found filter recipe becomes an entry in `rules.fil.recipes` under its own id. Every function takes `rules`, so the brew steps, the timer, the feedback and the anchors work with it as they are. `useData().rules` holds them.
- Shots remember which recipe they were pulled with (`recipe_id`, only when it isn't the app's own). A bag's log is kept per recipe, as brews are today. So a new recipe starts fresh, and going back continues where K was.
- The feedback counts the time from the recipe's window, or it would "correct" the recipe at once.
- `brewMoment` learns recipes whose valve is open all along: the water falls between the pours, and the server fills up.

### The recipe on the bag

`roaster_recipe` is plain text today and does nothing. 08 calls it a strong prior that beats the generic table. The form now shows what the app reads in it ("Filter: 15 g, 250 g, 94 °C") with a tick, **Start from this recipe**, on by default.

### Screens

- **Recipes** (`/bags/:id/recipes`), from the coffee's page and from Today. The app's own recipe, the ones added, and **Find a recipe**: search with Claude, or paste any recipe. Each recipe shows theirs and yours side by side, why they differ, and the link.
- **The converter picture**: two scales, their grinder above and K's dial below. The marker drops from theirs to K's.
- **Today** says whose recipe it is, and "How this was worked out" lists every number with its source.

## C. Claude

`src/claude/question.ts` writes both questions. They hold what is on the bag and nothing about K. `AskClaude` is one sheet for both: copy the question and open Claude, paste the answer.

`helper/` holds the Cloudflare Worker, one file of about 150 lines:

- `POST /ask` with `{ question, pictures, search }`. It checks where the request comes from and the passcode, builds the request to Claude with the official SDK, and passes Claude's answer on as it comes in. Passing it on unread keeps it inside the free plan's 10 ms of computing time and keeps the connection alive on the phone.
- Model `claude-opus-5-6`, which K can change in one place. Limits on length, pictures and searches are in the helper, not in the app, so a leaked passcode can't run up more than that. K's own monthly limit in the Claude Console is the last stop.
- The address and the passcode stay on K's phone, not in the backup and not in this repository.
- Links in an answer are compared with the pages Claude really opened. One that isn't among them gets a note to check the numbers there.

**Rejected:** asking for JSON with a schema (see "One form"). Letting the app hold the key. A database of recipes in the app (nobody keeps it up to date).

## Motion

K wants the app packed with animation, so each wait and each change of state gets one, by the rules of part 1: nothing blocks a tap, recipe numbers don't move, Reduce Motion keeps only fades.

| Where | What moves |
|---|---|
| Reading a photo | A band of light over the photo, frames that draw themselves and light up line by line |
| The form filling in | Each filled field lights up once, from top to bottom |
| Downloading the reader | A bar that fills, under a bag that hops |
| Searching | The pages Claude opens pass by under a glass, with their real names |
| A converted recipe | The marker drops from their scale to K's |
| Using a recipe | The card turns to "In use" with a tick |
| The timer, valve open | Water rises with each pour, falls in between, and the server fills |

## Checks

- Test first for the parser, the lines, the conversion, the engine, the learning, the backup and the helper.
- The 16 photos again, through the real app in a browser. Target: no fewer facts than in the trial, and the names of roaster and coffee filled in for at least 12 of 16.
- The helper runs in Cloudflare's local test tool against a stand-in for Claude. Real Claude, real Cloudflare and a real iPhone can't be tested here, and K is told so.
- Part 1's checks again: 390 and 320 px, 200% text, dark, Reduce Motion, offline, an update from the live version with K's data.

## Not in this part

Roast level from a photo of beans. Recipes for milk drinks and iced filter from elsewhere. Keeping photos (done in part 3). Sharing recipes.
