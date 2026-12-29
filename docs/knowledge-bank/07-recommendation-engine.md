# 07. Recommendation engine (v1.1)

How the app turns a bean profile into a first recipe and improves from feedback. Numbers live in `data/espresso_rules.json`, `data/filter_rules.json` and `data/conversion.json`. `reference/reference_engine.py` implements this file and generates `tests/golden_cases.json`; the app must reproduce those cases. Most weights are `[heuristic]` starting values for the learning loop to overwrite.

## Flow

```
photo(s) ──> parse label (+ optional bean-colour estimate) ──> BeanProfile (+ confidence per field)
                                                                   │
user profile (gear, basket, anchors + anchor_context, water, storage temp) ─┤
                                                                   ▼
                                   resolve roast class, modifiers, effective age
                                                                   ▼
            espresso recipe (dose, yield, time window, TCA preset + flush level, grind)
            filter recipe (brewer, dose, water, temp, grind, pour schedule)
            a recipe from elsewhere, carried over to this gear, in place of either
                                                                   ▼
                       user brews ──> ShotLog / BrewLog (time, yield, two-axis taste, cues)
                                                                   ▼
                         next-shot suggestion (ordered rules) + model update (learning)
```

## Step 1. Resolve roast class

Classes: `very_light`, `light`, `medium_light`, `medium`, `medium_dark`, `dark`.

Priority, highest first:

1. Agtron number on the label (bands in `04`).
2. Roast word in a labelled field or next to a context word (glossary and matching rules, `08`).
3. Intended use: "filter roast" nudges lighter, "espresso roast" nudges darker, "omni" is neutral.
4. Tasting notes (priors in the glossary).
5. Bean-photo colour estimate (confidence ≤ 0.5).
6. Default `medium`, confidence 0.3.

Combine 2-5 as weighted votes when they disagree. Keep `roast_confidence` (0-1). Below 0.5, show the recipe with a note such as "assumed medium-light from tasting notes; tell me if the bag says otherwise".

## Step 2. Espresso recipe

### Bean features

For any bean, `features(bean)` sums the roast baseline and the modifiers that apply:

| Class | Ratio | Target temp (°C) | Grind (steps) |
|---|---|---|---|
| very_light | 2.8 | 96 | -3 |
| light | 2.5 | 95 | -2 |
| medium_light | 2.3 | 94 | -1 |
| medium | 2.0 | 93 | 0 |
| medium_dark | 1.9 | 91.5 | +1 |
| dark | 1.7 | 90.5 | +2 |

| Modifier | Grind (steps) | Temp (°C) | Ratio | Dose (g) | Basis |
|---|---|---|---|---|---|
| Washed, high altitude | 0 | +0.5 | 0 | 0 | Clive direction |
| Natural | +1 | -1 | 0 | 0 | Clive direction `[sourced]` |
| Honey | +0.5 | -0.5 | 0 | 0 | |
| Experimental (anaerobic etc.) | +1 | -2 | -0.2 | 0 | PDG direction `[sourced]` |
| Wet-hulled | +1 | -1 | -0.1 | 0 | |
| Altitude > 1,800 masl | -1 | 0 | 0 | 0 | Clive direction `[sourced]` |
| Altitude < 1,200 masl | +1 | 0 | 0 | 0 | |
| Decaf | 0 | -1.5 | -0.1 | +0.5 | BH community direction `[sourced]` |
| Robusta, liberica or excelsa | +1 | -1 | -0.2 | 0 | |
| Frozen | +2 | 0 | 0 | 0 | home-barista, Decent direction `[sourced]` |
| Aging (see below) | 0 to -4 | 0 | 0 | +0.5 after day 42 | Clive direction `[sourced]` |

Overlap damping: when the roast class comes from the label with confidence ≥ 0.7, halve the altitude modifiers (grind and temp) and halve the process temperature and ratio nudges. The roaster has already roasted dense coffees lighter. `[heuristic; direction from Rao 2024]`

### Anchor context

The user calibrates on whatever bag is open, so offsets are relative to the anchor bag, not to an imagined medium washed coffee:

```
grind_offset_steps = features(new_bag).grind - features(anchor_bag).grind
espresso_setting   = espresso_anchor + 0.1 * clamp(grind_offset_steps, -5, 5)
round to 0.05 (half a subdivision; the 064S is stepless)
```

Temperature and ratio come from `features(new_bag)` directly. With no calibration, use anchor 1.8 with the default context (medium, washed, medium altitude, arabica, room temperature, 10 effective days) and mark the recipe `uncalibrated`.

If the anchor was ground from frozen and the new bag is frozen too, the frozen modifier cancels. Same for natural, decaf and so on.

### Aging model

```
effective_age_days = room_days * 1.5 ^ ((storage_temp_c - 21) / 10)     // frozen days count 0
grind_drift_steps  = 0 if effective_age <= 21 else max(-4, -(effective_age - 21) / 14)
dose_drift_g       = +0.5 if effective_age > 42 (within basket limits)
```

The Q10 of 1.5 for whole-bean degassing comes from Labuza (2001) via the SCA staling review. `storage_temp_c` defaults to 30 (no air conditioning) or 25 (air conditioned). Once a bag has 3+ shots spread over 7+ days, use its fitted slope instead. Rest warnings use real days at room temperature, unscaled: days in the freezer don't count as rest. `[heuristic]`

### Dose

Dose = basket rating (stamped, or the largest dose that passes the coin test) + dose modifiers, clamped to rating ±1 g. With both, use the smaller. If the rating is unknown, use 18 g and show "run the coin test first". `[sourced: Clive, Rao]`

### Time window from yield

```
yield_g  = round(dose * ratio)
window_s = [25, 30] + (yield_g - 2 * dose) / 2.0      // upper bound capped at 36; the lower bound then stays at least 4 s below it
```

At 18 g: light 45 g → 29.5-34.5 s; dark 1:1.7 (31 g) → 22.5-27.5 s. Feedback always uses the shot's actual yield. Fast-flow mode uses a fixed 15-22 s. `[heuristic; Rao: avoid shots over ~35 s]`

### Temperature: preset and flush level

```
preset  = nearest of presets {1: 91.0, 2: 93.3, 3: 94.4} to target_temp     // never auto-pick 4
extra_s = clamp(3 - (target_temp - preset_temp) / 0.5, 0, 6)
level   = nearest of {hot: 0 s, standard: 3 s, cool: 6 s}
instruction: "flush until the stream runs steady, then <extra> s more, wait 30 s"
```

Temperature moves one step per suggestion: another flush level first, then the next preset at the level closest to one flush level (1.5 °C) away, so a step called hotter is never cooler. A new preset waits until the machine is switched on again (`06`). Preset 4 only under the rule in `06`. No decimal degrees in the UI unless a group thermometer is logged. `[sourced technique: home-barista HX guide, WLL; TCA magnitudes heuristic]`

### Modes

- Classic (default).
- Fast-flow for light and very light: grind = anchor + 6 steps (range +4 to +10), ratio 2.8-3.0, window 15-22 s. `[heuristic]`
- Allongé (later): up to 1:5 in about 30 s. `[sourced: Decent, Rao]`

### Output

Always a range and the next move, never one bare number:

- Dose, yield (±2 g), time window
- TCA preset, flush level and instruction, rebound wait
- Grind setting, RPM, feed method
- "If faster than X s and sour, go finer by N. If slower than Y s and bitter, go coarser."
- Confidence, `uncalibrated` flag, rest warning, and the `rule_trace` with tags

## Step 3. Filter recipe

1. Pick a template from `data/filter_rules.json` by brewer (Hoffmann 1-cup V60 by default).
2. Water temperature by roast: very_light 100, light 99, medium_light 96, medium 94, medium_dark 91, dark 89 °C; natural -1, experimental -4 (floor 88), decaf -3. `[sourced direction: Hoffmann, PDG; heuristic numbers]`
3. Grind: `filter_anchor + 0.1 * offsets`. Offsets: very_light -6, light -5, medium_light -3, medium 0, medium_dark +3, dark +5; natural +2, honey +1, experimental +3, wet-hulled +2; altitude high -2, low +2; brewer (Ultimate V60 +2, Switch +5, batch +10, 4:6 +20, iced V60 -5). `[heuristic]`
4. RPM 800-900. `[sourced: Coffee Chronicler]`
5. Store `brewer` and `filter_paper` with the anchor. A paper change is a re-anchor event. `[sourced: Vibrant paper test]`
6. Grind changes in feedback: 5 steps by default, 10 when total time misses by more than 45 s. Change grind before temperature. `[heuristic; Batali 2020]`
7. A new bag of a coffee that was dialed in before starts from its last balanced brew with the same brewer, paper and recipe: coffee, water, temperature, grind, steep time and way of brewing. That is the user's own number, so it comes before the formula. `[heuristic]`
8. A paper without its own anchor starts from the newest anchor of another paper for the same brewer, and stays marked uncalibrated. `[heuristic]`

## Recipes from elsewhere

A recipe from the library (`data/recipe_library.json`), printed on the bag, typed in or pasted from a website was made for other gear. `data/conversion.json` holds every number that carries it over, `src/engine/convert.ts` does the work, and `reference_engine.py` does the same for the `conversions` in the golden cases.

The converted recipe goes through the engine above like the app's own, with the same dose limits, presets, anchor and trace. What it says replaces what the roast level would ask for. Everything it doesn't say comes from the rules, as always. In the `rule_trace`, `recipe_ratio`, `recipe_dose`, `recipe_temp`, `recipe_time` and `recipe_grind` say what came from it.

### Espresso

| Theirs | On this gear | Tag |
|---|---|---|
| Ratio | Kept, within the lowest and highest `ratio_range` of any roast level (1:1.5 to 1:3.2) | `[sourced]` their recipe |
| Dose | Kept when the basket takes it (rating ±1 g). Otherwise the usual dose, with their ratio | `[sourced]` their recipe |
| Temperature | Their degrees, mapped to the nearest preset and flush level | as in step 2 |
| Time | Moves the middle of the time window towards theirs, by at most `learning.window_centre.max_shift_s` (5 s). A time that starts at the first drip gets `first_drip_default_s` (7 s) first | `[heuristic]` |
| Grind | Never converted. One click decides a shot, and zero differs between two grinders of the same model. The grind stays the user's own anchor plus the bean's offsets, moved by what the new time asks for in the sensitivity model | `[heuristic]` |
| Pressure profile | Can't be copied. The TCA stays at about 9 bar, and the app says so | |

Example: 18 g in, 45 g out, 35-40 s, 94 °C. The usual window for 45 g is 29.5-34.5 s, so it moves by 5 s to 34.5-39.5 s, the grind goes 1.4 steps finer, and 94 °C is preset 3 with the standard flush.

### Filter

| Theirs | On this gear | Tag |
|---|---|---|
| Pours for a V60 or another cone | The same pours on the Switch with its valve open: it is a V60 02 then. More than 500 g is scaled down | `[heuristic]` |
| A Switch recipe with its valve steps | Kept. Scaled down when more than 250 g would stand behind the closed valve | `[sourced: Coffee Chronicler]` |
| A V60 recipe without its pours | Their coffee, water and temperature with the pours of the 1-cup V60 recipe, valve open | `[heuristic]` |
| Another method, or a Switch recipe that doesn't say when the valve opens | Their ratio and temperature in the app's own Switch recipe | `[heuristic]` |
| Temperature | Kept, also below the 88 °C floor of step 3 | `[sourced]` their recipe |
| Total time | Kept, with 20 s either way when it is a single number. Without one: 45-105 s after the start of the last pour | `[heuristic]` |
| Grind as a setting | See below | `[heuristic]` |
| Grind in words ("medium-fine") | The offset of the recipe that is described with that word | `[heuristic]` |

### A filter grind from another grinder

Honest Coffee Guide puts most grinders on one size chart and says which of their settings suit a V60. The place of their setting in their range gives the place in the range of this grinder:

```
place   = (theirs - their_finest) / (their_coarsest - their_finest)
on_dial = 3.3 + place * (9.3 - 3.3)                  // the 064S range in gear.json
grind   = own + chart_share * (on_dial - own)        // chart_share = 0.5
```

24 clicks on a Comandante C40 (15-25) is 0.9 of the way, which is 8.7 on the 064S. The user's own anchor moves the result, as it does for every recipe.

The chart is rough. The V60 settings people commonly use on seven grinders land anywhere from 6.3 to 10.7 on the 064S, and the guide's own pages disagree with each other by up to about 2 numbers. The user's anchor is better evidence for this grinder, and their setting is better evidence for how coarse the method is, so the app starts halfway between the two, shows both, and lets the first brew decide. `[heuristic]`

A setting outside `place_limits` was for another drink or written another way, so it is not converted. Neither is one for a grinder that isn't in the list.

### Feedback and learning

- Each recipe has its own log per bag. A new recipe starts fresh, and going back to an earlier one continues where it was.
- The feedback measures the time against the recipe's own window. Otherwise it would "correct" the recipe at once. After the first balanced shot, the window learned from the bag takes over.
- The grind steps that a recipe's time asked for are left out of what the bag teaches, and out of what other coffees start from. An anchor taken with such a recipe keeps them in its context (`recipe_grind_steps`), so the next coffee starts right.
- The ratio of such a recipe says nothing about the ratio the user likes, so it doesn't count for `learning.preferred_ratio`.

## Step 4. Feedback loop

After each shot the user gives a two-axis taste (`10-tasting-and-feedback.md`): extraction -2 (very sour) to +2 (very bitter), strength -2 (weak) to +2 (intense), plus flags (`sour_and_bitter`, `drying`, `vegetal`, `harsh`, `salty`, `stale`) and optional cues (`first_drip_s`, `spurts`, `uneven_side`, `channeling_seen`).

Only the extraction axis feeds grind, ratio and temperature rules. The strength axis feeds ratio and dose.

Espresso rules run in this order; first match wins (full JSON in `espresso_rules.json`):

1. choked
2. channeling (sour_and_bitter or harsh flag, spurts, uneven_side, channeling_seen, first drip < 5 s): prep checklist, no grind change. When it happens again right after the checklist: 2 steps coarser, unless the shot ran fast. An early first drip can also mean a far too coarse grind (`02`), so it doesn't count in a fast shot or a simply balanced cup, and otherwise only until the checklist has been shown for it
3. roast defect (vegetal twice after raising extraction): ratio -0.2, then one step cooler, then stop adjusting. It stays in force for the whole run of vegetal shots
4. more than 5 s too fast → finer, whatever the taste
5. more than 5 s too slow → check dose/headspace, then coarser, whatever the taste
6. fast and sour → finer
7. slow and bitter → coarser
8. slow and sour → check dose/headspace, then 2 steps coarser, then hotter
9. fast and bitter → prep checklist, then cooler, then ratio -0.2
10. in window, drying → prep checklist once, then on to rule 11 or 12 by taste
11. in window, sour → ratio +0.25, then hotter, then finer
12. in window, bitter → ratio -0.25, then cooler, then coarser
13. balanced, weak → ratio -0.2
14. balanced, intense → ratio +0.2
15. balanced → save as dialed for this bag, whatever the time; learn the window centre from it

Rules 4 and 5 leave a simply balanced cup alone (no sourness, bitterness or flag, and the right strength). "Dialed" keeps the planned recipe when the shot was within 2 g of yield and 0.3 g of dose, because small misses on the scale would add up. The window centre moves at most 5 s from the usual one (`learning.window_centre`). `[heuristic]`

A balanced score with the salty flag counts as sour in rules 6, 8 and 11, and with the drying flag as bitter in rules 7, 9 and 12 (`10`).

A ratio change starts from the ratio the shot really had, but "longer" never lands below the planned yield and "shorter" never above it. The result stays within the lowest and highest `ratio_range` of any roast level. `[heuristic]`

Grind step size for rules 4-7 comes from the sensitivity model, clamped to 1-6 steps. One variable per suggestion, with the reason shown ("ran 9 s fast and sour: 3 steps finer"). Every step of a rule has its own explanation (`explain`, then `explain_next`).

Filter rules: `feedback_rules` in `filter_rules.json`. They work the same way, in this order:

1. sour and bitter at once, or sour with a dry or harsh finish → wet the coffee evenly, then coarser, then hotter
2. drying right after a finer grind → undo it, then cooler; drying otherwise → coarser, then cooler
3. balanced, the right strength, not harsh or salty → save as dialed, whatever the time
4. stalled → coarser, then water first (and cooler for a natural or experimental coffee)
5. harsh → wet it evenly, then coarser, then cooler; salty → hotter, then finer
6. sour and intense → less coffee first, because sourness in filter rises with strength (UC Davis data behind the 2024 SCA chart) `[sourced]`, then finer
7. fast and sour → finer, finer again, then hotter; slow and bitter → coarser, coarser again, pour gently, then cooler. The first step is twice as far when the time misses by more than 45 s
8. slow and sour → hotter, then a 30 s longer steep `[sourced: Hario UK]`, then finer
9. bitter and weak → more coffee, then coarser; bitter at any other speed → coarser, then cooler
10. sour at a normal speed → finer, then hotter, then a longer steep
11. strong and slow → less coffee, then coarser; weak or strong but otherwise right → more or less coffee, then finer for weak, or hot water in the cup for strong

A ratio change moves the coffee, not the water (`ratio_change`). Four rules work on top of these `[heuristic]`:

- **Halfway** (`halfway`): a change that would reach or pass a recipe which already tasted the opposite way goes halfway instead, for grind, temperature, coffee and steep time. Closer than `min_change`, the rule's next step is used.
- **A second try** (`repeat_before_change`): a recipe that has been balanced only changes when two of its last three cups were off the same way.
- **Back to balanced** (`back_to_balanced`): when the user changed one setting of a balanced recipe and the cup is off, that setting goes back.
- **Small misses** (`small_miss`): a balanced brew within 0.5 g of coffee and 5 g of water keeps the plan.

Vegetal and stale add a note instead of a change (`flag_notes` in `tasting.json`): no setting fixes the roast or old beans.

## Step 5. Learning

| What to learn | How | Starting value |
|---|---|---|
| Grinder sensitivity | Model `ln(time_s - first_drip_s) = a - b * setting_steps` per bag, feed method and RPM. Fit `b` as the median of pairwise slopes where only grind changed, shrunk toward the prior with weight n / (n + 3). `steps = round((ln(t_actual) - ln(t_target)) / b)` | b = 0.13 per step (about 3 s per step around a 21 s flow phase) `[heuristic]` |
| Expected time | The same model the other way round: `time = first_drip + (last_time - first_drip) * exp(-b * steps) + (yield - last_yield) / late_flow_g_per_s`, where `steps` leaves out what the beans' age asks for since then. From the last shot of the bag with this dose and RPM that counts for the sensitivity. Shown beside the dial and never used for a suggestion; no number under 12 s or over 60 s | `[heuristic]` |
| Per-bag dialed offset | dialed setting minus predicted setting, averaged over the bag's balanced shots | 0 |
| Modifier weights | Once ≥ 8 dialed bags, ridge regression of dialed offset on bean features, blended with priors | Tables above |
| Similar-coffee lookup | Must match roast class, process, decaf, bean state and species group. Then the same coffee, the same roaster, the same altitude band and the most recent win, in that order. Start from its dialed offset (`learning.similar_coffee`) | home-barista advice `[sourced]` |
| Aging drift | Within-bag slope of setting vs effective age once 3+ balanced shots span 7+ days | Model above |
| Preferred ratio per roast class | Average of the last 10 balanced straight shots, once there are 3, within `ratio_range` (`learning.preferred_ratio`) | Tables above |
| Per-roaster priors | Roast-level calibration and rest advice from the user's corrections | None |

### Guardrails `[heuristic]`

- Never finer than `chirp_point + 0.3` when known. Max 6 steps per suggestion. Dose within basket rating ±1 g.
- No learning from the first shot after a change of water, basket, burrs, feed method, RPM, flow control or puck screen. Exclude 2 shots after maintenance.
- No sensitivity update from shots under 12 s or over 60 s.
- A balanced shot more than 5 s outside its usual window stays the recipe of its bag, but isn't offered as the grinder's anchor. Other coffees shouldn't start from a lucky cup.
- Two shots with identical inputs more than 4 s apart: pause learning, show the prep checklist. `same_inputs` says how close counts as identical. Neither shot counts until a repeat lands within 4 s of one of them. A shot whose own taste or signs ask for the prep checklist isn't compared, and its time never feeds the sensitivity.
- Weight the first shot of a session, and tastes judged through milk or ice, at 0.5.
- If `timer_source == first_drip`, add `first_drip_s` (default 7) before comparing.
- Warn when warm-up is under 30 minutes.

Keep every prior in config, so a re-anchor or burr change resets the learned layer without losing logs. `learning.re_anchor_on` lists the changes that do. The other gear changes only skip the next shot. Burr work also clears `chirp_point`, because the dial's zero moves. Beans going into or out of the freezer shift the grind by the `frozen` modifier, on top of any suggestion.

## Worked example (golden case `eth_washed_light`)

Bag: Ethiopia, Yirgacheffe, washed, 1,950-2,200 masl, "light roast", jasmine, bergamot, peach. 13 days off roast, stored at 30 °C. 18 g basket. Uncalibrated (anchor 1.8, default context).

Espresso:

- Roast `light` from the label, confidence 0.9, so overlap damping applies
- Grind: light -2, high altitude -1 × 0.5 = -2.5 steps vs anchor context 0 → 1.8 - 0.25 = 1.55
- Temp: 95 + 0.5 × 0.5 (washed, high) = 95.25 °C → preset 3, delta +0.85 → extra 1.3 s → hot level (flush until steady, no extra, wait 30 s)
- Ratio 2.5 → 18 g in, 45 g out (43-47 g); window 29.5-34.5 s
- Effective age 13 × 1.44 = 18.7 days: no aging drift; rest 13 ≥ 7 days, OK

Filter (Hoffmann 1-cup V60): 15 g, 250 g, 99 °C, grind 9.0 - 0.5 - 0.2 = 8.3 at 850 RPM, ~3:00. Iced V60: grind 7.8.

## Data model (minimum)

- `UserProfile`: gear, baskets (rating, coin-test result), `espresso_anchor` + `anchor_context`, `filter_anchor` + brewer + paper, `chirp_point`, sensitivity fits, water profile, `storage_temp_c`, taste calibration score, `timer_source`
- `Bean`: roaster, name, origin, region, producer, variety, species, process, altitude range, roast class + confidence, tasting notes, decaf, blend components, recipes from elsewhere and which of them is in use
- `Bag`: bean id, roast date, open date, freeze date, frozen flag, weight
- `Recommendation`: inputs snapshot, outputs, rule trace with tags
- `ShotLog` / `BrewLog`: settings actually used, time, yield, first drip, two-axis taste, flags, cues, drink type, notes

JSON Schemas are in `data/schemas.json`.
