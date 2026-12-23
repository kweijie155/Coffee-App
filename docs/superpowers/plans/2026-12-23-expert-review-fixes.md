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

Added when the report is in.

## Part C: UI/UX

Added when the report is in.
