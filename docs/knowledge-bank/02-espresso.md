# 02. Espresso

## Default starting recipe

18 g in, 36 g out (1:2), 25-30 s, about 93 °C. Hoffmann's espresso course, Rao's *Espresso Extraction* and Barista Hustle all use roughly this as the starting point. `[consensus]`

The 18 g assumes an 18 g basket. Dose to the basket's rating, within ±1 g, and run the headspace test before the first recommendation (see Baskets below). `[sourced: Clive, Rao]`

## Dial-in order

1. Fix the dose to the basket.
2. Pick the ratio from the roast level (table below).
3. Grind to land the time window.
4. Taste, using the two-axis input in `10-tasting-and-feedback.md`.
5. Adjust grind for extraction, then fine-tune yield for the strength/extraction balance.
6. Change temperature last, or when the roast or variety changes. `[consensus: Klatch, Fresh Cup, Clive]`

Expect three to five shots per new bag. `[sourced: Clive Coffee]`

### The modern counterpoint (Lance Hedrick)

Hedrick argues ratio should be the main dial-in variable and time should be ignored once you are in a sensible range. He starts coarser, because very fine grinds raise puck resistance and make the puck uneven. `[sourced: Hedrick video as summarised on home-barista.com and Recapio]` A written summary of his reference video puts his target near 1:2.5; his Flair light-roast guide lands nearer 1:2.8 (16 g to 45 g) with long, low-pressure shots that don't transfer directly to a 9 bar E61. `[sourced: Recapio, Flair Espresso]`

His fast-flow shots for very light coffees ran well under 20 s and at low pressure, which some forum members consider a filter/espresso hybrid. `[sourced: home-barista.com]`

App implication: offer two modes for light roasts. "Classic" (finer, 1:2.5, time from the yield model) and "Fast-flow" (about +6 steps coarser than the anchor, 1:2.8-1:3, 15-22 s). Let the user pick by taste.

## Recipes by roast level

For an 18 g double. Times are total time from lever up on the E61.

| Roast | Ratio | Yield | Time (display) | Brew temp | TCA preset | Source |
|---|---|---|---|---|---|---|
| Dark | 1:1.5-1:1.8 | 27-32 g | 22-28 s | ~91 °C | 1 | Clive (ratio) `[sourced]`; WLL (TCA mapping) `[sourced]` |
| Medium-dark | 1:1.8-1:2 | 32-36 g | 24-30 s | 91-93 °C | 1 or 2 | `[heuristic]` interpolation |
| Medium | 1:2-1:2.2 | 36-40 g | 25-30 s | ~93 °C | 2 | `[consensus]` |
| Medium-light | 1:2.2-1:2.5 | 40-45 g | 27-33 s | 93-94.5 °C | 3 | `[heuristic]` interpolation |
| Light | 1:2.5-1:3 | 45-54 g | 29-35 s | 94-96 °C | 3, hot flush level | Clive, Complete Home Barista, home-barista.com `[consensus]` |
| Very light / Nordic | 1:3, or fast-flow | 54 g+ | 32-36 s, or 15-22 s fast-flow | as hot as the machine allows | 3, hot level | Hedrick `[sourced]` |

The engine doesn't use fixed windows. It shifts the 25-30 s window by the yield: `window = [25, 30] + (yield_g - 2 × dose_g) / 2`, capped at 36 s. Longer ratios take longer, so changing yield doesn't push a shot "out of the window" and trigger a false grind change. Rao advises against espresso shots over about 35 s. `[heuristic model; Rao 2024 sourced]`

Notes:

- Light roasts need a finer grind, a hotter brew and a longer ratio. Kaffeemacher found all TCA presets ran below target, so persistent sourness on a light roast can be a machine limit rather than technique. `[sourced: Kaffeemacher]`
- A medium-roast setting is usually too coarse for a light roast. `[sourced: Seattle Coffee Gear]` Some guides tell beginners to start light roasts coarser to avoid choking and then step finer. `[sourced: Complete Home Barista]` The app starts at the light-roast offset and tells the user which way to move.

## Timing a shot without a timer

- The TCA has no shot timer. Use a 0.1 g scale with a timer, or the app's own timer. `[consensus]`
- Start at lever up (pump on). The count includes the E61 pre-infusion. `[consensus: home-barista.com]` First drops usually appear 7-8 s after the pump starts. `[sourced: home-barista.com]`
- Many scales auto-start when weight first changes, which is the first drip, not lever up. That drops the 5-8 s fill and makes every shot look fast. Store `timer_source` (`lever_up`, `first_drip`, `app`). For `first_drip`, add the logged `first_drip_s` (default 7 s) before comparing to the window. `[heuristic]`
- App timer: one big button at lever up, a second tap at first drip, stop at lever down. `[heuristic]`
- Stop by weight. Stop a couple of grams early to allow for drips after the lever goes down. `[sourced: Whole Latte Love]` The app's timer says when to lower the lever: 2 g before the yield (`stop_early_g`).

## What to watch during the shot

A 58 mm bottomless portafilter for the E61 is the cheapest diagnostic upgrade. With the stock spouted portafilter, the user can still log first-drip time and whether the two streams match. `[consensus]`

| Cue | Likely meaning | Engine action |
|---|---|---|
| First drops 7-10 s after lever up, spread across the basket | Normal E61 fill | None |
| First drops under 5 s, or from one spot | Channel, or grind far too coarse | Channeling rule, but not when the shot also ran fast `[low confidence]` |
| Spurts or a fine spray | Channel or pinhole: uneven distribution, tapping, poor levelling | Prep checklist; don't change grind `[sourced: home-barista.com naked extraction guide]` |
| One side blonds early | Side channel: tilted tamp or knocked basket | Level the tamp `[sourced: same]` |
| Whole stream blonds by about 15 s and gushes | Too coarse, too hot, or no cooling flush | Finer, or flush `[sourced: same]` |
| Thick or thin crema | Freshness, roast and robusta content more than extraction | Not an extraction signal `[consensus]` |

ShotLog fields: `first_drip_s`, `spurts`, `uneven_side`, `early_blond_s`. These feed only the channeling rule, never grind direction. `[heuristic]`

## Baskets and dose

- Dose to the basket rating within ±1 g. Clive advises staying within 1-2 g of the stamped size; large underfills cause heavy channeling. Rao says to dose what the basket is rated for. `[sourced: Clive headspace article, Rao 2024]`
- Headspace (coin) test: tamp, put a clean coin of about 2 mm on the puck, lock in the portafilter without brewing, remove. A slight imprint is right; a deep imprint means too much coffee; no mark means extra headspace. Barista Hustle suggests about 2 mm and notes there's no evidence an exact 1-2 mm is optimal. `[sourced: Barista Hustle]`
- In tests Barista Hustle cites, more headspace gave slightly higher, more consistent extraction; spacers that cut headspace lowered EY by 0.5-1.5%. `[sourced: Barista Hustle]`
- K's TCA: Rocket doesn't publish stock basket sizes. One buyer says Rocket's separately sold 18 g basket is larger than the Appartamento's tapered stock double, so the stock double may hold under 18 g. Onboarding asks for the stamped size; if there is none, run the coin test at 16, 17 and 18 g and store the largest that passes. `[sourced anecdote: Seattle Coffee Gear; heuristic flow]`
- A puck screen takes up its own thickness in headspace (Clive's example: 1.85 mm). Re-run the coin test after adding one. `[sourced: Clive]`
- Precision baskets (VST, IMS, Weber, Sworksdesign) have straight walls, tighter hole tolerances and rated sizes such as 15, 18, 20 and 22 g. Any basket change is a re-anchor event. `[consensus]`

## Puck prep

| Step | Why | Evidence |
|---|---|---|
| WDT (stir with 0.4 mm needles to the bottom) | Breaks clumps that cause density variation | Ribes' puck-prep comparison: WDT shots more even, higher EY, better taste `[sourced]`; Clive: WDT alone fixes channeling for most home users `[sourced]` |
| Level, consistent tamp | Even resistance | `[consensus]` |
| No tapping after tamping | Taps crack the puck surface | `[sourced: Seattle Coffee Gear]` |
| Dose matched to basket | See above | `[sourced]` |
| Puck screen (optional) | Fewer channels, cleaner shower screen | `[sourced: home-barista.com, anecdotal]` |
| RDT (a drop of water on the beans) | Cuts static and clumping on the 064S | `[sourced: 064S owner]` |

## Other shot styles

| Style | Recipe | Notes |
|---|---|---|
| Ristretto | 1:1-1:1.5 | Stronger, more concentrated |
| Normale | 1:2 | Default |
| Lungo | 1:2.5-1:3 | Milder; many light roasts land here |
| Low-dose fast shot ("turbo") | ~15 g, coarser, 40 g out, under ~15 s | Cameron et al. (Matter, 2020) found extraction peaks and then falls as grind gets finer, because flow becomes uneven. They ran at 6 bar because 9 bar clogged fine grinds on their rig, and proposed grinding to the finest setting that still flows evenly, or downdosing. Lower pressure raised EY and widened the usable grind range. The "turbo shot" name came later. `[sourced: Cameron et al. via OSTI, CoffeeGeek]` |
| Allongé | Coarse, up to about 1:5, 6-9 bar | Decent's Allongé profile: 1:5 in about 30-35 s. Rao lists it as an option for very light roasts `[sourced: Decent, Rao 2024]` |

TCA constraint: brew pressure is set internally (no external OPV), so treat it as fixed near 9 bar unless the user changed the OPV or fitted a flow paddle (see `06`). Turbo-style shots on the TCA mean grinding coarser at 9 bar.

Higher EY isn't an error in itself. Decent's Blooming profile cites 24-30% EY. `[sourced: Decent]`

## Troubleshooting rules

Rules run in this order; the first match wins. One change per shot. The full rule set is `feedback_rules` in `data/espresso_rules.json`.

| # | Observation | Likely cause | First fix | If that fails |
|---|---|---|---|---|
| 1 | Choked (under half the yield after 45 s) | Far too fine, dump feeding, overdose | 6 steps coarser | Check feed method, dose vs basket, headspace |
| 2 | Sour and bitter together, harsh, spurts, one side faster, or a first drip under 5 s (once, and not in a fast shot or a cup that was simply balanced) | Channeling | Puck-prep checklist; don't touch grind `[consensus]` | 2 steps coarser, because a slightly coarser grind flows more evenly `[direction: Cameron et al.; heuristic size]`. After a fast shot, the checklist again |
| 3 | Vegetal or grassy on 2 shots after extraction was raised | Roast defect, not grind | Stop grind changes; shorter ratio `[sourced direction: Rao]` | One step cooler, then stop adjusting |
| 4 | More than 5 s too fast, unless the cup was simply balanced | Far too coarse | Finer, steps from the sensitivity model (1-6). The taste says little until the time is close `[heuristic]` | |
| 5 | More than 5 s too slow, unless the cup was simply balanced | Far too fine, or overdosed | Check dose and headspace, then coarser (1-6 steps) `[heuristic]` | |
| 6 | Fast and sour | Under-extracted, low resistance | Finer (1-6 steps) | Raise dose 0.5 g within basket limits (by hand; the app only changes grind here) |
| 7 | Slow and bitter or drying | Over-extracted | Coarser (1-6 steps) | Lower dose 0.5 g (by hand, as in row 6) |
| 8 | Slow but sour | Past the point where flow stays even, or overdosed `[sourced direction: Cameron et al.]` | Check dose and headspace, then 2 steps coarser | One temperature step hotter |
| 9 | Fast but bitter or drying | Channel, or a hot shot | Prep checklist | One step cooler, then ratio -0.2 |
| 10 | In window but drying | Channeling first, then over-extraction | Prep checklist, once | Rows 11 or 12, by taste |
| 11 | In window but sour | Under-extracted | Ratio +0.25 | One step hotter, then 1 step finer |
| 12 | In window but bitter | Over-extracted | Ratio -0.25 | One step cooler, then 1 step coarser |
| 13 | Balanced but weak | Strength too low | Ratio -0.2 | |
| 14 | Balanced but intense | Strength too high | Ratio +0.2 | |
| 15 | Balanced | Dialed | Save, whatever the time. Misses within 2 g of yield and 0.3 g of dose stay out of the recipe, or they would add up | |

Other notes:

- Shots speed up as a bag ages. The aging model pre-adjusts grind (see `07`); Clive also suggests raising dose, within basket limits. `[sourced: Clive]`
- Too-fresh coffee (below the minimum rest) tastes harsh and astringent. Warn only and let the first shot decide grind. `[sourced: Clive]`
- Some Ethiopians and decafs produce many fines and choke even after grinding coarser. Drop the dose by 1 g before going coarser again. `[sourced: Rao 2024]`
- Same settings, different results: puck prep, dose accuracy, the HX flush routine, or feed rate on the 064S.
