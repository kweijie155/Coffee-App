# Expert review fixes: plan

> **For agentic workers:** use superpowers:executing-plans to work through this task by task. Steps use checkbox (`- [ ]`) syntax. Every logic change starts with a failing test (superpowers:test-driven-development).

**Goal:** fix what three expert reviews (espresso, filter, UI/UX) found in the app, and take over the improvements that are worth it, before milestone 4 goes live.

**Approach:** the numbers and the words of a rule live in `docs/knowledge-bank/data/*.json` with a tag. The engine (`src/engine`) reads them, the app layer (`src/app`) replays the log, and the screens only show the result. So a fix is usually a rule, a small engine change and a line on a card.

**Tech stack:** as it is. TypeScript, React, Vite, Vitest, one CSS file. No new libraries.

The full reports are in `docs/review/`. Each finding was checked against the code before it got a place here.

---

## Part A: filter

Report: `docs/review/2026-12-filter.md`. All findings with a proof were run again on the current engine with a script of our own.

| Finding | Decision | Why |
|---|---|---|
| F1 It forgets what it tried and can go round in circles | Fix | Reproduced: 94 °C sour, 96 °C bitter, 94 °C sour, for ever. Same for 15 g and 16 g |
| F2 Slow and sour gets no advice | Fix | Reproduced. Hario UK's Switch guide has the answer: 30 seconds longer with the valve closed |
| F3 One odd cup throws away a balanced recipe | Fix | Reproduced. A recipe that was balanced now changes only when two of its last three cups were off the same way |
| F4 Later suggestions explain the wrong thing | Fix | Reproduced: "Grind 5 steps coarser" was explained with "before touching the grinder" |
| F5 The timer contradicts "water first" and forgets it | Fix | True in the code. The recipe card, the timer and the next brew must follow the method |
| F6 A second bag of the same coffee starts from the wrong recipe | Fix | The last balanced recipe of that coffee is K's own number, so it comes before the formula |
| F7 Salty, harsh, vegetal and stale do nothing | Fix | Reproduced. Salty and harsh get a rule, the other two a note |
| F8 Strength is answered with the grind | Fix, with one change | In an immersion brew strength follows the dose (Liang 2021). A slow bitter brew stays "coarser first", as Hario UK says |
| F9 Say how to pour and stir | Fix | Words only |
| F10 A new paper starts from the default setting | Fix | The rules file already calls the other paper a prior. It stays marked uncalibrated |
| F11 Steep time as a setting of its own | Now, not later | F2 needs a timer that follows a longer steep, and a setting does that better than a trick |
| F12 Say which way the grind moved on a new bag | Do | It is K's own question, for espresso and filter |
| Drying and sour at once is always answered with coarser | Fix | Same cause as sour and bitter: uneven |
| "The grind follows their age" in Settings is only true for espresso | Fix | Words only |

### Task A1: rules that explain every step, and new rules

**Files:** `docs/knowledge-bank/data/filter_rules.json`, `docs/knowledge-bank/data/tasting.json`, `src/engine/rules.ts`, `src/engine/brewFeedback.ts`, tests in `src/engine/brewFeedback.test.ts` and `src/engine/filterRules.test.ts`

Rules after the change, in order (`->` is `next_if_still`):

| Rule | When | Steps |
|---|---|---|
| uneven | sour and bitter at once | wet it evenly -> 5 steps coarser -> 2 °C hotter |
| past_peak | drying right after going finer | go back -> 2 °C cooler |
| uneven_sour | sour with a dry or harsh finish | as uneven |
| drying | drying | 5 steps coarser -> 2 °C cooler |
| dialed | balanced, not harsh or salty | repeat this |
| natural_stall | natural or experimental, stalled | 5 steps coarser -> water first -> 2 °C cooler |
| stalled | stalled | 5 steps coarser -> water first |
| harsh | harsh, not sour or bitter | wet it evenly -> 5 steps coarser -> 2 °C cooler |
| salty | salty, otherwise balanced | 2 °C hotter -> 5 steps finer |
| sour_intense | sour and intense | less coffee -> 5 steps finer |
| fast_sour | fast and sour | 5 (or 10) steps finer -> 5 finer -> 2 °C hotter |
| slow_sour | slow and sour | 2 °C hotter -> 30 s longer steep -> 5 steps finer |
| slow_bitter | slow and bitter | 5 (or 10) steps coarser -> 5 coarser -> pour gently -> 2 °C cooler |
| bitter_weak | bitter and weak | more coffee -> 5 steps coarser |
| bitter | bitter | 5 steps coarser -> 2 °C cooler |
| hollow | sour at a normal speed | 5 steps finer -> 2 °C hotter -> 30 s longer steep |
| heavy_slow | intense and slow | less coffee -> 5 steps coarser |
| weak_clean | only weak | more coffee, again -> 5 steps finer |
| strong_clean | only intense | less coffee, again -> add hot water to the cup |

- [x] Test: each rule's steps and their own explanation (`explain_next`, one line per step in `next_if_still`)
- [x] Test: every rule with `next_if_still` has as many `explain_next` lines
- [x] Test: when nothing can change, the explanation is the reason why
- [x] Test: vegetal and stale add their note from `tasting.json` `flag_notes`
- [x] Rules, types and engine; run `npx vitest run src/engine`

### Task A2: memory for grind, temperature, dose and steep, and a second try

**Files:** `filter_rules.json` (`halfway`, `repeat_before_change`, `back_to_balanced`, `small_miss`), `src/engine/brewFeedback.ts`, `src/engine/brewFeedback.test.ts`

Four rules on top of the ordered ones:

1. **Halfway.** A past cup counts against a change when it should have given no more than the new recipe and was still too bitter (or no less, and was still too sour), at the same dose. A change that turned the taste from one side to the other is halved first.
2. **A second try.** A recipe that has been balanced only changes when two of its last three cups were off the same way.
3. **Back to balanced.** When K changed one setting of a balanced recipe and the cup is off, that setting goes back.
4. **Small misses.** A balanced brew within 0.5 g of coffee and 5 g of water keeps the plan, so misses on the scale don't add up.

- [x] Test: the two loops from F1 end (94 and 96 °C give 95 °C; 15 and 16 g give 15.5 g)
- [x] Test: a sour cup at 94 °C doesn't stop a coarser grind at 96 °C
- [x] Test: for about 1,500 pretend coffees the same recipe is never asked for twice
- [x] Test: the second try, for each setting, and not for another recipe
- [x] Engine; compared with the reviewer's simulation (14 brews of 75 coffees, 30 times each; "10 steps per taste step"):

| | As reviewed | Reviewer's patch | Now |
|---|---|---|---|
| Last four cups on target | 76% | 87% | 91% |
| Never balanced in 14 brews | 3.6% | 0.8% | 0.2% |
| Goes round in circles | 20% | 0.7% | 0.1% |
| "Nothing to change" | 7.8% | 2.6% | 1.7% |

The model of the coffee is the reviewer's, so only the differences between the columns mean something.

### Task A3: steep time and water first, on the card, in the timer and in the next brew

**Files:** `filter_rules.json` (`steps[].with_valve`, `techniques.water_first`, `steep_change`), `schemas.json` (`BrewPlan`), `src/engine/brewFeedback.ts` (`totalTimeRange`, `drawdownFromTime`), `src/app/brewSteps.ts`, `src/screens/BrewTimer.tsx`, `Today.tsx`, `BrewDetails.tsx`, `BrewForm.tsx`

`BrewPlan` gets two optional fields: `steep_s` (when the valve opens, if not at the recipe's own time) and `technique` (a method that stays, `water_first`). They travel with the plan, so the draft, the saved brew, the export and the next suggestion have them without extra code.

- [x] Test: `brewSteps` moves the stir and the valve with `steep_s`, and starts with the coffee for `water_first`
- [x] Test: the target time and the drawdown guess move with `steep_s`
- [x] Test: "Dialed in" keeps the method and the steep time
- [x] Screens, then a check in the browser

### Task A4: better starting points

**Files:** `filter_rules.json` (`learning`), `src/app/filterLearning.ts`, `src/app/plan.ts`, `src/app/learning.ts`, `src/engine/filter.ts`, `src/screens/Today.tsx`, `src/ui/RecipeDetails.tsx`, tests beside them

- [x] Test: a new bag of the same coffee starts from its last balanced brew with the same brewer, paper and recipe; another coffee doesn't
- [x] Test: a new paper starts from the newest anchor of another paper and stays uncalibrated
- [x] Test: on a new bag the card says how far the grind moved from the last coffee and the largest reason, for espresso and filter (`src/app/compare.ts`)
- [x] Test: the card says which way to turn the dial from the last thing K ground, espresso or filter (also E2)

### Task A5: words

- [x] `prepare`, the four steps and the even pour, from Hario UK and Square Mile
- [x] Settings: warm rooms, "and the espresso grind follows their age"

---

## Part B: espresso

Report: `docs/review/2026-12-espresso.md`. Each finding was read against the code. The reviewer's simulation is run again on our own version at the end.

| Finding | Decision | Why |
|---|---|---|
| E1 "Dialed in" repeats what was poured, not the recipe | Fix | True (`feedback.ts`). 1.5 g over each time turns 36 g into 46.5 g in 8 shots |
| E2 The card compares the grind with this bag only | Done in A4 | It is K's own question |
| E3 A gusher with an early first drip gets the puck checklist | Fix, and a bit further | An early drip in a fast shot says "too coarse", not "uneven". It also shouldn't take "dialed in" away from a cup that was simply balanced |
| E4 One lucky cup moves the time window without limit, and can become the anchor | Fix | True. The window moves 5 s at most, and the anchor question waits for a shot near the usual time. An anchor K already saved stays |
| E5 Up to 6 steps per shot when far off | Fix | Rule data only. The size still follows from the time |
| E6 "Stop at 45 g" forgets the drips | Fix | The knowledge bank says to stop early, and Whole Latte Love gives a couple of grams |
| E7 "One step hotter" can be colder | Fix, with another order | True by the app's own numbers. Flush first, then the next preset at the level closest to one step, so it never jumps from preset 1 to 3 |
| E8 Far off the time, some tastes never lead to the grinder | Fix | Grind first when the time is more than 5 s outside the window and the cup wasn't simply balanced |
| E9 Two good cups can earn "check your puck prep" | Fix | A balanced cup is dialed in. The pause in learning stays |
| E10 The checklist has no way out | Fix | The second time in a row: 2 steps coarser, unless the shot ran fast |
| E11 The words repeat the rule | Fix | Every step says why, names the sign that led to it, and explains the jargon |
| E12 Milk makes a dark roast's shot longer | Fix | `11-milk-and-iced.md` says to shorten it |

### Task B1: what a balanced shot keeps, teaches and offers (E1, E4, E9)

**Files:** `espresso_rules.json` (`learning.window_centre.max_shift_s`), `src/engine/feedback.ts`, `src/engine/learn.ts`, `src/app/learning.ts`, `src/screens/ShotDetails.tsx`, tests beside them

- [x] Test: 8 balanced shots, each 1.5 g over, keep the plan at 36 g; a shot 5 g over becomes the new recipe
- [x] Test: a balanced shot at 16 s moves the window by 5 s, not 11.5 s
- [x] Test: a balanced shot more than 5 s outside the window isn't offered as an anchor, and the page says why
- [x] Test: balanced again at a very different time says "Dialed in" and still teaches nothing

### Task B2: time first when it is far off (E3, E5, E8, E10)

**Files:** `espresso_rules.json` (`feedback_rules`, `guardrails`), `src/engine/feedback.ts`, tests

- [x] Test: 36 g in 12 s goes finer by the time, with or without an early drip, whether sour, bitter or weak
- [x] Test: an early drip in time still gets the checklist once, but not when the cup was balanced
- [x] Test: up to 6 steps, never more, also after rounding
- [x] Test: spurts twice in a row get 2 steps coarser, but not when the shot ran fast

### Task B3: hotter is hotter (E7)

**Files:** `src/engine/tca.ts`, `src/engine/feedback.ts`, `espresso_rules.json` (`temperature_step_order` goes), tests

- [x] Test: for every brewing state, "hotter" has more degrees and "cooler" fewer, and the flush comes before the preset
- [x] Test: a preset change says that it waits for the next time the machine is switched on

### Task B4: stop early, and shorter shots for dark roasts in milk (E6, E12)

**Files:** `espresso_rules.json` (`stop_early_g`, `drink_presets.dark_roast_in_drinks`), `src/engine/drinks.ts`, `src/screens/Timer.tsx`, `src/app/plan.ts`, tests

- [x] Test: a dark roast's latte is no longer than the longest shot of that roast
- [x] Timer: "Lever down at 34 g", about 36 g in the cup. Suggestions say "in the cup" too

### Task B5: words (E11)

**Files:** `espresso_rules.json` (`explain`, `explain_next`, `puck_prep_checklist`), `src/engine/feedback.ts`, tests

- [x] Test: every later step has its own explanation, and the reason names the sign
- [x] The checklist says what WDT, RDT and headspace are

### Task B6: check

- [x] The reviewer's simulation on our version, next to the version before (300 pretend bags in each row, the same ones in both columns). The number is how often the shots of a bag taste right:

| The grinder at the first shot | Before | Now | Difference |
|---|---|---|---|
| Right | 71.0% | 72.1% | +1.1 (± 0.9) |
| 3 steps off | 61.3% | 64.8% | +3.5 (± 1.7) |
| 6 steps off | 57.3% | 69.8% | +12.5 (± 2.2) |
| 9-12 steps off | 54.2% | 65.2% | +11.0 (± 1.8) |
| Every cup 1.5 g over | 43.4% | 55.4% | +12.0 (± 1.8) |
| Shots that vary more | 62.4% | 70.6% | +8.1 (± 1.7) |

The model of the coffee is the reviewer's, so only the differences mean something. A variant that goes to the grinder the second time a fast shot was uneven gave the same results, so the simpler version stays.
- [x] `npm run golden`, `npm test`, `npm run build`, and the espresso screens in the browser
- [x] Knowledge bank `02`, `06`, `07`, `11` and `SPEC.md` say the same as the rules

## Part C: UI/UX

Added when the report is in.
