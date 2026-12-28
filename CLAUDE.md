# Coffee app

Personal app for K, a home barista in Singapore. K photographs a coffee bag, the app reads the label, and it returns a starting espresso recipe and filter recipe for K's own gear. K logs each shot with how it tasted, and the app suggests the next adjustment and learns K's grinder over time.

K is new to app development. Prefer simple, well-known tools, and explain non-obvious choices in a few lines in each PR description.

## K's gear

- Espresso: Rocket Appartamento TCA. E61 heat exchanger, lever group, temperature presets 1-3 for brewing (4 is for steam), no shot timer, no brew gauge.
- Grinder: Timemore Sculptor 064S. Stepless dial 0-16. In this project 1 step = 0.1 on the dial.
- Filter brewer: Hario V60 Switch 02 (glass) with Hario V60 tabbed papers. A paper change is a re-anchor event. See `docs/knowledge-bank/data/gear.json`.

## Where the coffee knowledge lives

Read these before writing or changing any recipe logic. They are referenced in backticks on purpose so they load only when needed.

- `docs/knowledge-bank/README.md`: index, confidence tags, the ten rules the app must respect
- `docs/knowledge-bank/07-recommendation-engine.md`: the algorithm spec
- `docs/knowledge-bank/08-photo-parsing.md`: label fields, matching rules, vision prompt, confidence rules
- `docs/knowledge-bank/10-tasting-and-feedback.md`: the two-axis taste input and calibration
- `docs/knowledge-bank/06-my-gear.md`: TCA flush routine, baskets, 064S calibration
- `docs/review/expert-review.md`: the independent review behind v1.1 (background only)
- `docs/knowledge-bank/data/*.json`: every number the engine uses, the taste words and exercises (`tasting.json`), plus JSON Schemas
- `docs/knowledge-bank/reference/reference_engine.py`: a small executable reference of the engine
- `docs/knowledge-bank/tests/golden_cases.json`: expected outputs for sample beans

## Rules

- Coffee numbers come only from `docs/knowledge-bank/data/*.json` or from the user's learned data. Never hardcode a ratio, temperature, offset or time window in app code. If a rule is missing, add it to the JSON with a `tag`, then use it.
- Keep each rule's confidence tag in the recommendation's `rule_trace`. Show the user when a recipe is uncalibrated or low-confidence.
- A feedback suggestion changes one variable at a time and says why.
- Grind recommendations are offsets from the user's calibrated anchor, never absolute truths.
- Never commit API keys or secrets. Claude API calls go through a small serverless proxy that holds the key; the browser never sees it.
- Shot logs and bean data stay on the device by default (IndexedDB), with JSON export and import.
- UI text is plain English. Never use the en dash character; use a hyphen.

## Definition of done

- Tests pass, including every case in `docs/knowledge-bank/tests/golden_cases.json`.
- The app builds and runs. Show evidence: the command you ran and its output, or a screenshot.
- If you changed a JSON rule file, the golden cases still pass or you updated them and said why.

## Proposed stack (confirm in SPEC.md)

- Installable phone web app (PWA), TypeScript, Vite, a mainstream UI framework.
- Hosting on GitHub Pages.
- Label reading on the phone itself (PaddleOCR, `src/reader/`). Claude is the second opinion for a bag, through a small Cloudflare Worker that holds the key (`helper/`). See SPEC.md 4.8 and 5.3.
- Recipes from elsewhere come from the app's own library (`docs/knowledge-bank/data/recipe_library.json`) or are pasted. K doesn't want the Claude API to search for them. See SPEC.md 6.6.

## Commands

- Needs Node 22.12 or newer, and Python 3 for `npm run golden`
- Install: `npm install`
- Dev server: `npm run dev`, then open the localhost URL it prints
- All tests: `npm test`
- One test file: `npx vitest run src/engine/espresso.test.ts`
- Tests in watch mode: `npm run test:watch` (in your own terminal; in a Claude session it runs once and exits)
- Type check and build: `npm run build` (output in `dist/`)
- After changing a JSON rule file: `npm run golden`, then `git diff docs/knowledge-bank/tests/golden_cases.json`, then `npm test`. Some tests hold expected numbers; update the ones you meant to change, and explain any change in the PR
- The helper for Claude: its tests are part of `npm test`, or `npx vitest run helper`. `helper/README.md` has K's set-up steps and how to run it here
- Try the built app, including offline: `npm run build`, then `npm run preview`
- Deploy: automatic. Every push to `main` runs the tests, then publishes to https://kweijie155.github.io/Coffee-App/ (`.github/workflows/ci.yml`). Needs Settings > Pages > Source set to "GitHub Actions" once
