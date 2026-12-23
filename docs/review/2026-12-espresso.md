# Espresso review

Written on 23 December 2026 by a reviewer working as an espresso expert, about the app at commit 2b7e4b2. It is kept as written, apart from local file paths.
What was done with each finding is in docs/superpowers/plans/2026-12-23-expert-review-fixes.md.

## Bottom line

- The starting recipes and the direction of nearly all advice are sound. With the grinder set about right, the app gets a simulated K to a balanced cup in 1-3 shots.
- Two things break what comes after: "Dialed in: repeat this" does not repeat the recipe (E1), and "keep it as it is" is wrong whenever K has ground anything else in between (E2). E2 is K's own question.
- The first bag on an uncalibrated grinder is the weak spot. Three small fixes (E3, E4, E5) belong together there.
- For a grinder that already starts close, none of my changes gave better cups in the simulation. The gain is in the first bag, and in not drifting away afterwards.

## Does the card answer K's question at every stage?

Read from the real `EspressoToday` screen, rendered with test data.

| Stage | What the card says about the grind | Good enough? |
|---|---|---|
| Nothing ever logged | "Start here, then log the taste" and the dial at the start setting | Yes |
| New bag, another coffee logged before at 1.80 | Same words. Nothing about how the new 1.55 relates to 1.80 | No (E2) |
| After a shot that needs a grind change | "Grind 3 steps finer", old and new marked on the dial | Yes |
| After a shot that needs another change | "keep it as it is" | Yes, if nothing else was ground since |
| Dialed in | "keep it as it is" | Same condition |
| Back to this bag after a filter brew at 9.1, or another coffee at 1.40 | "Dialed in: repeat this", "keep it as it is" | **Wrong (E2)** |
| A 9 s gusher with the first drip logged | "keep it as it is" | **Wrong (E3)** |
| Beans two weeks older | "1.5 steps finer than your balanced shot, because the beans are 14 days older" | Yes, very good |

## Findings, most important first

### E1. FLAW. "Dialed in: repeat this" changes the recipe every time
Impact high, effort S, certain.

- **Now:** after a balanced shot the next target is what K really poured, not the recipe (`feedback.ts:545`, `next: { ...keep, dose_g: shot.dose_g, yield_g: shot.yield_g }`). The same file says the opposite 200 lines earlier: "Dose and yield carry over as planned, because small misses on the scale aren't decisions" (338-339). `ShotDetails.tsx:81` promises "Repeat these settings."
- **Run** (medium, 18 g, every cup balanced, K always 1.5 g over, which is inside the app's own +/-2 g): target 36, 37.5, 39, 40.5, 42, 43.5, 45, 46.5 g in 8 shots. One gram under each time: 36 down to 29 g. The time window moves along (25-30 becomes 30.2-35.2 s).
- **K notices:** a recipe they loved turns thin or sour over two weeks while the app keeps saying "repeat this".
- **Change:** in that branch, keep the plan when the shot landed close to it: yield within `yield_tolerance_g` (2 g) and dose within `same_inputs.dose_g` (0.3 g). Both numbers exist already. Outside that, use what was poured, as now.
- **Risk:** low. Bags that have already crept stay where they are. One test changes ("dialed: ... keeping what was really pulled").
- **Simulation:** with 1.5 g of drips after stopping, the chance that a cup tastes balanced went up about 7 points (+/-1.7). Without drips, no difference.

### E2. FLAW. "Keep it as it is" ignores what K ground last (K's question)
Impact high, effort S, certain.

- **Now:** `Today.tsx:131` takes the last shot of THIS bag, and line 114 compares the dial only with that. K has one grinder for all bags and for filter. Rendered: bag dialed at 1.80, then a filter brew at 9.1, card says "Grinder dial: keep it as it is". Same after another coffee at 1.40.
- **K notices:** following the words literally pulls espresso at a filter setting. For a new bag they still have to work out "finer or coarser than now?" themselves.
- **Change:** find the newest shot or brew across all bags (`data.shots`, `data.brews`) and say one of:
  - same setting: "Leave it at 1.80."
  - different: "Turn it finer: from 9.1 to 1.80." with "You last ground filter at 9.1."
  - new bag: "Turn it finer: from 1.80 to 1.55, 2.5 steps." Optionally the reason from the rule trace ("lighter roast, grown higher").
  - nothing logged: "Set it to 1.55."
- **Risk:** K may have moved the dial by hand, so say "you last ground at", not "the dial is at". No coffee numbers needed.

### E3. FLAW. A gusher gets "check your puck prep, pull the same again", but only if K logged the first drip
Impact high on a first bag, effort S, certain. Do together with E4.

- **Now:** 36 g in 9 s, very sour and weak. Without a first drip: "Grind 4 steps finer". With first drip 3 s: "Check your puck prep, then pull the same recipe again / Ran 16 s fast and sour. / Signs of channeling. Fix prep before touching grind." Cause: the early-drip cue in the channeling rule (`feedback.ts:200`, rule at `espresso_rules.json:372`) is checked before the time.
- **K notices:** the more they log, the worse the advice, and they pour a second gusher.
- **Change:** let an early drip count as a prep sign only when the shot was not also too fast. Spurts, an uneven side and the "harsh" or "sour and bitter" tastes stay as they are. Knowledge bank `02` already says an early drip can mean a far too coarse grind.
- **Risk:** alone, it left some simulated bags stuck; with E4 that went away. Two tests change.
- **Simulation:** grinder 9-12 steps too coarse: first advice was the checklist in 195 of 200 bags.

### E4. FLAW. One lucky cup moves the time window without limit, and can become the grinder's saved starting point
Impact high when the grinder starts far off, effort S, certain about the behaviour.

- **Now:** `feedback.ts:208-218` centres the window on the balanced shot, however far. One balanced cup at 16 s moves a medium from 25-30 s to about 14-19 s. After that 16 s is "in time", so the grind is never made finer and the yield goes back and forth (37, 40, 36 g in one run whose best setting was 4 steps finer). Balanced at 48 s, then 40 s and bitter reads "Ran 5 s fast and bitter".
- **Also:** a balanced cup at 16 s or 50 s can be saved as the anchor (`canAnchor`, `learning.ts:201`). The "Uncalibrated" tag then disappears and the next coffee starts at a setting known to run 16 or 50 s, next to a promise of 25-30 s.
- **Change:** `learning.window_centre` (`espresso_rules.json:842`): add `"max_shift_s": 5`, tag heuristic (the window's own width). Offer an anchor only when the shot's time is inside the window plus that limit. Otherwise say: "Balanced, but far from the usual time. Pull one a little finer before you save it as your starting point."
- **Risk:** some light roasts really are best fast. "Dialed in" still stands for them; only an off-tasting cup would now bring grind advice. Three tests change.

### E5. IMPROVEMENT. Allow up to 6 steps when the shot is far off (4 now)
Impact medium-high on a first bag, effort S (JSON only), fairly sure.

- **Now:** published 064S espresso settings span 0 to 2.9 on the dial (honestcoffeeguide.com), and the numbers depend on each grinder's zero point (completehomebarista.com). A start 6-12 steps off is realistic, and the app walks there 4 steps at a time.
- **Change:** `guardrails.max_grind_change_steps_per_shot` 4 to 6 (line 679), the clamps in `fast_sour` and `slow_bitter` to `1, 6`, `choked` 5 to 6. Tag heuristic. The size still comes from how far off the time was, so a near miss still gets 1-2 steps.
- **Simulation:** grinder 6 steps too coarse, with E3 and E4: right recipe after 2.5 shots on average instead of 4.2, 90% by shot 3 instead of 10. Of the package, this fix carried the most.
- **Risk:** a grinder twice as sensitive as assumed could overshoot. With sensitivities from 0.07 to 0.25 per step, later chokes did not rise. Six tests change; golden cases do not.

### E6. FLAW. The timer says "Stop at 45 g"; the knowledge bank says stop a couple of grams early
Impact medium, effort S, certain about the contradiction.

- **Now:** `Timer.tsx:73` against `02-espresso.md:54` ("Stop a couple of grams early to allow for drips", sourced: Whole Latte Love). With E1 this makes every balanced recipe creep upwards.
- **Change:** new JSON value `stop_early_g: 2`, tag "sourced: Whole Latte Love" (https://www.wholelattelove.com/blogs/how-to/how-to-dial-in-grind-size). Timer: "Lower the lever at 43 g. About 2 g more drips in, so it ends near 45 g."
- **Risk:** if K already stops early they land a little short, inside the +/-2 g range.

### E7. FLAW. "One step hotter" can be colder, and nothing says how to change the preset
Impact medium but rare (about 1 simulated bag in 20 changes temperature), effort S, certain by the app's own numbers.

- **Now:** the order at `espresso_rules.json:334` is not in temperature order. 1-hot 92.5 to 2-cool 91.8 is -0.7 °C, 2-hot 94.8 to 3-cool 92.9 is -1.9 °C, both sold as hotter. "Cooler" has the mirror problem. A medium natural with a printed roast starts at 2-cool, so its first "cooler" is hotter.
- **Also:** a preset is set by raising the lever before switching on (`06-my-gear.md:31`), so a preset change mid-session means a restart and reheating. The app only says "preset 3, flush level cool".
- **Change:** `tca.ts:66`: same preset first (flush only); when that runs out, the allowed state nearest to one flush level away (1.5 °C, from the JSON's 3 s x 0.5 °C). Tested result: 2-standard 93.3, 2-hot 94.8, 3-hot 95.9; 1-hot 92.5, 3-standard 94.4. For a preset change add: "Set preset 3 the next time you switch the machine on." The knowledge bank asks to confirm those steps against the manual first.
- **Keep the preset 4 exception by hand.** My prototype loses it: a very light roast could no longer go from 3-hot to 4-cool, because by the app's numbers that step is only +0.4 °C. (Which also means preset 4 buys almost nothing for its 40 minute warm-up.)
- **Risk:** all these degrees are the app's estimates (the machine has no gauge). Four tests change, two of them about preset 4.

### E8. FLAW. When the time is far off, some tastes never lead to the grinder
Impact medium, effort S, sure as a barista; the simulation shows no measurable gain either way.

- **Now:** 36 g in 12 s and bitter: checklist, then "Brew one step cooler", then shorter shots; the grind stays at 1.80 for ever. 17 s, balanced but weak: "Pull a shorter shot" beside "Ran 8 s fast". 45 s, balanced but strong: "Pull a longer shot". 55 s and sour: 2 steps coarser once, then only hotter.
- **Change:** one rule before `fast_sour`: more than 5 s outside the window and not simply balanced, use the grind, sized from the time. Words: "36 g in 12 s is much too fast, so fix the grind first. The taste will tell you more once the time is close." JSON: `far_off_s: 5`, tag heuristic. Visible prep signs still come first.
- **Keep** the two checks that `slow_sour` shows now (dose, headspace); my trial rule dropped them.
- **Risk:** low; nearer to the window the present rules stay. Six tests change, because they use shots more than 5 s off as examples.

### E9. FLAW. Two good cups can earn "check your puck prep"
Impact medium-low, effort S, certain.

- **Now:** balanced at 25 s, then balanced at 30 s, both inside the 25-30 s window: "Check your puck prep, then pull the same recipe again. Pulled the same way as an earlier shot, but the time was 5 s different" (`feedback.ts:517`).
- Normal spread explains it: one forum test measured an average deviation of 1.2-1.3 s at best and 2.4-2.6 s otherwise (home-barista.com t91282, search extract). By my arithmetic, two honest identical shots differ by more than 4 s about 8% to 36% of the time.
- **Change:** when the cup tasted balanced, keep the pause in learning but show "Dialed in". One test changes.

### E10. FLAW. The checklist has no way out
Impact medium, effort S, certain about the behaviour.

- **Now:** "harsh" or "sour and bitter" gives the same 7-item checklist every time (run: 5 in a row). In the simulation 22% of bags that started 6 steps too fine saw it twice running, 43% at 9-12 steps.
- **Change:** second time in a row, shot not fast: "You've checked the puck and it still looks uneven. Grind 2 steps coarser: a slightly coarser grind flows more evenly." JSON number 2, tag heuristic, background Cameron et al. 2020, Matter 2:631-648 (coarser can be more even and repeatable). After it, 0-6% of bags.
- **Risk:** no measurable change in cups. The benefit is that K isn't told the same thing again. No test changes.

### E11. FLAW. The words repeat the rule instead of explaining it
Impact medium, effort S, my judgement as a trainer.

- The reason never names the sign that triggered it: "Ran 16 s fast and sour" when the trigger was the first drip at 3 s; "Ran in time (31 s) and bitter" when it was spurts. "Channeling", "ratio", "WDT", "RDT" and "headspace" are never explained.

| Now | Better |
|---|---|
| "Fast and sour: grind finer." | "The water ran through too fast and took out mostly the sour part. A finer grind slows it down." |
| "In time but sour: longer ratio, then hotter, then finer." | "The time is right, so leave the grind alone. A few more grams bring out more sweetness." |
| "In time but bitter: shorter ratio, then cooler, then coarser." | "The time is right, so leave the grind alone. Stopping sooner leaves the bitter end out." |
| "Balanced but weak: shorter ratio." | "The taste is right, just thin. Less water through the same coffee makes it stronger." |
| "Signs of channeling. Fix prep before touching grind." | "You saw spurts: water found a weak spot in the coffee. Even out the puck first; the grind may be fine." |

- The second and third rows answer "why not the grind?", which is half of K's question.

### E12. FLAW. Milk and iced drinks make a dark roast's shot longer
Impact low-medium (dark roasts only), effort S, fairly sure.

- **Now:** dark roast straight 31 g (1:1.7), latte and cappuccino 36 g (1:2.0), iced americano 40 g (1:2.2, 27-32 s). The roast's own range ends at 1:1.8, and `11-milk-and-iced.md:8` says to *shorten* for milk. `drink_presets` has an exception for light roasts, none for dark.
- **Change:** cap a drink's ratio at the top of the roast's own range for medium-dark and dark (32 g here). An iced americano gets its water from the glass, not the shot. Tag heuristic.

## Simulation

**Model:** true best grind -12 to +12 steps from the app's start; best yield, temperature, sensitivity (0.07-0.25 per step) and time drawn at random; shot times vary about 1.5 s; taste from ratio, grind and temperature with noise; channeling more likely when too fine. K follows every suggestion exactly. The app only sees what K would log. 5 coffees, 15 shots per bag. The model is mine, so read differences, not absolute numbers.

**What the app does now** (1,000 bags): first "Dialed in" at shot 1 (median) when the grinder is right, 2 when 3 steps off, 3 when 6 off; 90% by shot 3, 5 and 6. It never failed to get there in 15. With a pickier K and a harder coffee it took 5 shots (90% by 11), and 3% never got there. It returned to a recipe it had already left about once per bag, and showed about 2 checklists per bag, two thirds of them with no channeling.

**Now against the fixes together** (E1, E3, E4 without its anchor part, E5, E7-E10). Mean chance that shots 3-15 taste balanced; +/- is two standard errors, same bags on both sides:

| Situation | Now | Change with the fixes |
|---|---|---|
| Grinder starts right | 71% | +0.5 (+/-1.3), none |
| 3 steps off | 64% | +0.7 (+/-2.7), none |
| 6 steps off | 56% | **+12.8 (+/-3.8)** |
| 9-12 steps off | 50% | **+11.3 (+/-3.3)** |
| 1.5 g of drips after stopping | 47% | **+7.0 (+/-2.4)**, nearly all from E1 |
| Grind matters more / less in the model (0 and 6 off) | 59% / 57% | +9.2 (+/-3.6) / +12.3 (+/-3.0) |

Repeating the perfect recipe scores about 81%, so 100% is not on offer.

**Tests:** with the fixes off, my copy passes all 549 in `src/engine` and `src/app`. With all of them on, 22 fail, in 5 files, because they spell out today's behaviour. No golden case and no schema test is among them. Each needs a look, not just a new number.

## Tested and not worth building

- "Pull it again before changing anything" after one odd shot. I expected it to help. It cut changes from 4.3 to 3.1 per bag but gave no better cups, and made things worse while E1 was unfixed.
- Different moves for sour-and-weak or bitter-and-strong. Sensible on paper, no measurable gain.
- Going halfway between a sour and a bitter try. No measurable gain.
- Showing the expected time after a grind change. Only good to within about 6 s in 80% of cases, so little more than a check that K turned the right way.

## Good, keep as it is

- Starting recipes: every roast, process, decaf and robusta blend is sensible in size and direction for this gear, apart from E12.
- "Taste decides": a balanced cup counts whatever the time. E4 only limits what is learned from it.
- Bean age counted faster in a warm kitchen, with the reason shown.
- One change per suggestion, the rule trace, the "uncalibrated" and "guess" tags.
- The two "if the next shot runs fast / slow" lines under the recipe.

## Looked wrong, turned out fine

- Light roast 7 days old has no "still fresh" warning: right for 30 °C storage (about 10 effective days).
- Slow and sour goes coarser, not finer: right.
- Frozen beans go 2 steps coarser: right direction.
- "Choked" asks for 5 steps but moves 4: the guardrail caps it, on purpose.
- Balanced with a vegetal or stale note counts as dialed in: acceptable. Nothing uses the "stale" flag, though.

## Not checked

- Nothing here was tasted or timed on the real machine.
- The Rocket manual, and the real preset temperatures.
- baristahustle.com and home-barista.com could not be opened from this session. Facts from those and other sites come from search extracts, not from reading the pages.
- E2, E6, E11 and E12 were not simulated. The anchor limit in E4 was not built, only shown to be needed.

## Side effect of my work

The first test runs wrote to the project's own `node_modules/.vite` folder, because the review copy linked to it: a small results cache that git ignores. Nothing else in the project changed.
