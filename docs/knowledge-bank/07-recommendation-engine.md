# 07. Recommendation engine (v1.1)

How the app turns a bean profile into a first recipe and improves from feedback. Numbers live in `data/espresso_rules.json` and `data/filter_rules.json`. `reference/reference_engine.py` implements this file and generates `tests/golden_cases.json`; the app must reproduce those cases. Most weights are `[heuristic]` starting values for the learning loop to overwrite.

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

Temperature moves through the ordered states 1-cool, 1-standard, 1-hot, 2-cool ... 3-hot, one state per suggestion. Preset 4 only under the rule in `06`. No decimal degrees in the UI unless a group thermometer is logged. `[sourced technique: home-barista HX guide, WLL; TCA magnitudes heuristic]`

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

## Step 4. Feedback loop

After each shot the user gives a two-axis taste (`10-tasting-and-feedback.md`): extraction -2 (very sour) to +2 (very bitter), strength -2 (weak) to +2 (intense), plus flags (`sour_and_bitter`, `drying`, `vegetal`, `harsh`, `salty`, `stale`) and optional cues (`first_drip_s`, `spurts`, `uneven_side`, `channeling_seen`).

Only the extraction axis feeds grind, ratio and temperature rules. The strength axis feeds ratio and dose.

Espresso rules run in this order; first match wins (full JSON in `espresso_rules.json`):

1. choked
2. channeling (sour_and_bitter or harsh flag, spurts, uneven_side, channeling_seen, first drip < 5 s): prep checklist, no grind change. An early first drip can also mean a far too coarse grind (`02`), so it counts only until the checklist has been shown for it
3. roast defect (vegetal twice after raising extraction): ratio -0.2, then one step cooler, then stop adjusting. It stays in force for the whole run of vegetal shots
4. fast and sour → finer
5. slow and bitter → coarser
6. slow and sour → check dose/headspace, then 2 steps coarser, then hotter
7. fast and bitter → prep checklist, then cooler, then ratio -0.2
8. in window, drying → prep checklist once, then on to rule 9 or 10 by taste
9. in window, sour → ratio +0.25, then hotter, then finer
10. in window, bitter → ratio -0.25, then cooler, then coarser
11. balanced, weak → ratio -0.2
12. balanced, intense → ratio +0.2
13. balanced → save as dialed for this bag, whatever the time; learn the window centre from it

A balanced score with the salty flag counts as sour in rules 4, 6 and 9, and with the drying flag as bitter in rules 5, 7 and 10 (`10`).

A ratio change starts from the ratio the shot really had, but "longer" never lands below the planned yield and "shorter" never above it. The result stays within the lowest and highest `ratio_range` of any roast level. `[heuristic]`

Grind step size for rules 4-5 comes from the sensitivity model, clamped to 1-4 steps. One variable per suggestion, with the reason shown ("ran 9 s fast and sour: 3 steps finer").

Filter rules: `feedback_rules` in `filter_rules.json`. They work the same way, in this order:

1. sour and bitter at once → pour more gently, no grind change
2. drying right after a finer grind → undo it; drying otherwise → coarser, then cooler
3. balanced and the right strength → save as dialed, whatever the time
4. stalled → coarser, then water first
5. sour and intense → less coffee first, because sourness in filter rises with strength (UC Davis data behind the 2024 SCA chart) `[sourced]`
6. fast and sour → finer; slow and bitter → coarser; twice as far when the time misses by more than 45 s
7. bitter at any other speed → coarser, then cooler; sour at a normal speed → finer, then hotter
8. slow and strong → coarser
9. weak or strong but otherwise right → more or less coffee, grind unchanged

A grind change that would reach a setting which already tasted the opposite way goes halfway instead (`grind_step_defaults.halfway`). A ratio change moves the coffee, not the water (`ratio_change`). `[heuristic]`

## Step 5. Learning

| What to learn | How | Starting value |
|---|---|---|
| Grinder sensitivity | Model `ln(time_s - first_drip_s) = a - b * setting_steps` per bag, feed method and RPM. Fit `b` as the median of pairwise slopes where only grind changed, shrunk toward the prior with weight n / (n + 3). `steps = round((ln(t_actual) - ln(t_target)) / b)` | b = 0.13 per step (about 3 s per step around a 21 s flow phase) `[heuristic]` |
| Per-bag dialed offset | dialed setting minus predicted setting, averaged over the bag's balanced shots | 0 |
| Modifier weights | Once ≥ 8 dialed bags, ridge regression of dialed offset on bean features, blended with priors | Tables above |
| Similar-coffee lookup | Must match roast class, process, decaf, bean state and species group. Then the same coffee, the same roaster, the same altitude band and the most recent win, in that order. Start from its dialed offset (`learning.similar_coffee`) | home-barista advice `[sourced]` |
| Aging drift | Within-bag slope of setting vs effective age once 3+ balanced shots span 7+ days | Model above |
| Preferred ratio per roast class | Average of the last 10 balanced straight shots, once there are 3, within `ratio_range` (`learning.preferred_ratio`) | Tables above |
| Per-roaster priors | Roast-level calibration and rest advice from the user's corrections | None |

### Guardrails `[heuristic]`

- Never finer than `chirp_point + 0.3` when known. Max 4 steps per suggestion. Dose within basket rating ±1 g.
- No learning from the first shot after a change of water, basket, burrs, feed method, RPM, flow control or puck screen. Exclude 2 shots after maintenance.
- No sensitivity update from shots under 12 s or over 60 s.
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
- `Bean`: roaster, name, origin, region, producer, variety, species, process, altitude range, roast class + confidence, tasting notes, decaf, blend components
- `Bag`: bean id, roast date, open date, freeze date, frozen flag, weight
- `Recommendation`: inputs snapshot, outputs, rule trace with tags
- `ShotLog` / `BrewLog`: settings actually used, time, yield, first drip, two-axis taste, flags, cues, drink type, notes

JSON Schemas are in `data/schemas.json`.
