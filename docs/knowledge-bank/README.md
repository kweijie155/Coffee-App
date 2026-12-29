# Coffee knowledge bank: espresso + pour-over

Reference material for building K's coffee app. The user photographs a coffee bag (or the beans), and the app returns a starting recipe for K's gear: grind setting, dose, yield, shot time and brew temperature. It then refines the recipe from what the user tastes.

Version 1.1, 21 Dec 2026. v1 was reviewed by an independent coffee-expert reviewer; v1.1 applies its corrections and supplements (see "What changed" below).

## K's setup

| Item | Model | Key facts for the app |
|---|---|---|
| Espresso machine | Rocket Appartamento TCA | E61 heat exchanger, lever group, 4 temperature presets (no screen), vibratory pump, 58 mm portafilter, no shot timer, no brew gauge |
| Grinder | Timemore Sculptor 064S | 64 mm flat burrs, stepless dial 0-16 with 10 marks per number, espresso zone marked 1-4, 800-1200 RPM, single dose |
| Location | Singapore | Carbon-filtered tap water is a sound default; chloramine must be removed; warm storage ages beans faster (`05`) |
| Filter gear | Hario V60 Switch 02 (glass) with Hario V60 tabbed papers | A paper change is a re-anchor event. Stored under `filter_brewer` in `data/gear.json` |

## File map

| File | What's in it |
|---|---|
| `01-extraction-basics.md` | The physics and taste logic every rule builds on |
| `02-espresso.md` | Dial-in, recipes by roast, timing without a timer, shot cues, baskets and headspace, puck prep, ordered troubleshooting |
| `03-pour-over-and-drip.md` | Brewer and paper choice, Hoffmann, Kasuya, Rao and Switch recipes, batch brewers, filter troubleshooting |
| `04-beans.md` | Roast level, process, altitude, decaf, roast defects, rest days, opened bags, freezing |
| `05-water-and-climate.md` | Singapore PUB 2025 water vs SCA/SCAE/Rao targets, warm storage, humidity |
| `06-my-gear.md` | TCA presets, HX flush routine, lever and flow paddle, baskets; 064S dial model, feeding, break-in, calibration |
| `07-recommendation-engine.md` | The algorithm: anchor context, aging, time window, temperature states, recipes from elsewhere, ordered feedback rules, learning, guardrails |
| `08-photo-parsing.md` | How the app reads a photo, label fields, matching rules, dates, non-English roast words, what Claude is asked, image limits |
| `10-tasting-and-feedback.md` | Two-axis taste input, help text, calibration exercises, refractometer |
| `11-milk-and-iced.md` | Milk drinks and steaming on the TCA, iced pour-over, AeroPress, cold brew, iced espresso |
| `12-maintenance.md` | Backflushing, cleaning, no descaling, days of use, and which events reset learning |
| `09-sources.md` | Sources, the review, and known gaps |
| `data/gear.json` | Machine, grinder, basket, water and storage profiles |
| `data/espresso_rules.json` | Baselines, modifiers, anchor context, aging, time window, TCA states, feedback rules, guardrails, learning, drink presets |
| `data/filter_rules.json` | Recipes (incl. iced, AeroPress, cold brew), papers, temperatures, feedback rules |
| `data/conversion.json` | How a recipe for another grinder, machine or brewer is carried over: 30 grinders, grind words, brewers, limits |
| `data/recipe_library.json` | 48 recipes that roasters, baristas and champions published, each with its page, and what coffee it suits |
| `data/bean_glossary.json` | Label vocabulary, matching rules and stoplist, date rules, tasting-note priors, origin altitude defaults, growing regions, the words of a printed recipe |
| `data/maintenance.json` | Upkeep of the machine, the grinder and the water: how often, how, why, and what it does to learning |
| `data/tasting.json` | Taste labels, help table, reference cups, the two practice exercises, taste reliability check |
| `data/schemas.json` | JSON Schemas for BeanProfile, Taste, Recommendation, ShotLog, BrewLog, LibraryRecipe |
| `reference/reference_engine.py` | Executable reference of `07` |
| `tests/golden_cases.json` | Expected outputs for six sample beans, each before and after calibration, and for recipes from elsewhere (`conversions`); the app must reproduce them |

## Confidence tags

Every rule carries a tag. Keep it in the data so the UI can show how sure it is.

- `[sourced]` A named source states it (see `09-sources.md`).
- `[consensus]` Several expert or community sources agree.
- `[heuristic]` A starting value written for this app. Calibrate it from the user's logs and don't present it as fact.

## Rules the app must respect

1. Taste decides. Time and ratio are diagnostics; a balanced shot is saved whatever its time. `[consensus]`
2. Change one variable per shot or brew, and log every shot. `[consensus]`
3. Ask taste on two axes (sour to bitter, weak to intense) and calibrate the user's palate early. Beginners often call acidity bitter. `[sourced]`
4. Check for channeling before any grind rule. Sour and bitter together, spurts or a very early first drip mean fix the puck prep, not the grinder. `[consensus]`
5. Dark roasts extract easily: coarser, cooler, shorter ratio. Light roasts resist: finer, hotter, longer ratio. `[consensus]`
6. Grind numbers don't transfer between grinders or units. Express recommendations as offsets from the user's anchor, relative to the coffee the anchor was dialed on. `[sourced + heuristic]`
7. Dose to the basket. Run the coin (headspace) test before the first recommendation. `[sourced]`
8. On the TCA, temperature is 3 brewing presets times 3 flush levels after a flush-until-steady routine. No decimal degrees without a thermometer. `[sourced technique]`
9. Beans change over the life of a bag, faster in warm storage, not at all in the freezer. `[sourced direction]`
10. The label beats a photo of the beans for roast level. Match label words only in context; "store in a cool, dark place" is not a roast level. `[heuristic]`

## What changed in v1.1

- 22 factual corrections (0 high, 4 medium, 18 low), including the Kasuya 4:6 schedule, the turbo-shot study, the stock-basket dose assumption, Japanese roast words, and PUB's 2025 water data.
- Engine: anchor context, aging model with climate factor, yield-based time window, HX flush levels, ordered feedback rules with the two missing quadrants, log-scale grinder sensitivity, basket-limited dose, guardrails, context-aware label matching, timer-source correction.
- New: tasting and calibration, milk and iced drinks, maintenance, shot cues, timer workflow, brewer and paper choice, roast defects, E61 lever and flow paddle, 064S break-in, label dates.
- Reference engine and golden test cases for Claude Code.

## What changed since v1.1

- `data/tasting.json` (taste words and exercises) and many rules the app needed in numbers. `SPEC.md` section 9 lists every change with its tag.
- Recipes from elsewhere: a new part of `07` and `data/conversion.json`.
- A library of published recipes: `data/recipe_library.json`.
- Photos: `08` now says how the app reads one, and what Claude is asked.

## Suggested build order

Steps 1 to 4 are built.


1. Engine as a pure module that loads `data/*.json`, tested against `tests/golden_cases.json`.
2. Manual bean entry, recipe screen, shot log with two-axis taste and next-shot suggestions.
3. Onboarding: basket coin test, taste calibration, anchor shot; then per-user learning.
4. Photo parsing of bag labels (`08`).
5. Bean-photo roast estimation, last, as an optional hint.
