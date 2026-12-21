# Expert review: coffee knowledge bank v1

Reviewed 21 Dec 2026 against all 10 markdown files and all 5 JSON files in `/home/claude/coffee-knowledge-bank/`. Nothing in that folder was edited.

Access limits that shaped this review:

- Reddit (www.reddit.com and old.reddit.com) is blocked by this session's network policy (HTTP 403). Searches restricted to reddit.com and x.com returned no Reddit or X pages.
- home-barista.com forum threads failed to load. Its static articles (the HX guide, the naked-extraction pages, one pre-infusion thread) did load.
- So community input here comes from home-barista static pages, Barista Hustle, Clive Coffee, Whole Latte Love, Seattle Coffee Gear, Scott Rao's blog, Decent's docs, Coffee Chronicler and published papers. Where I quote a thread I could only see the title of, I say so.

Tags in the supplements follow the bank's convention: `[sourced]` with a URL, `[consensus]` for widely held expert practice, `[heuristic]` for my own starting values. Where a value is my judgment as a reviewer, it is tagged `[heuristic]` even when I'm fairly confident.

---

## 1. Verdict

The bank is well organised and honest about how sure it is. On the facts that matter most for K's gear it is accurate: the TCA preset temperatures and boiler pressures match Whole Latte Love, the 064S dial and RPM range match Coffee Chronicler and Complete Home Barista, and the Hoffmann V60, Rao V60 and SCA Golden Cup numbers check out. The factual errors are few and fixable; the worst are Kasuya's 4:6 pour schedule, a misframed turbo-shot study and an unverified 18 g basket assumption. The larger risks are in the engine. It applies bean modifiers as if every anchor were a medium washed fresh coffee, it checks channeling after the grind rules, it has no rule for slow-and-sour or fast-and-bitter shots, it keeps the time window fixed while it changes yield, and it promises half-degree temperature control that an HX machine can't deliver without a thermometer. The taste input has no vocabulary or calibration step, so the learning loop will train on mislabeled tastes unless that is added first.

---

## 2. Errors and corrections

22 items: 0 high, 4 medium, 18 low.

| # | Sev | File, section | As written | Correction | Source |
|---|---|---|---|---|---|
| 1 | Medium | `03` §3; `filter_rules.json` `kasuya_4_6` | Five pours of 60 g at 0:00, 0:45, 1:30, 2:15, 2:45 | Pours of 50, 70, 60, 60, 60 g (cumulative 50, 120, 180, 240, 300) at 0:00, 0:45, 1:30, 2:10, 2:40; remove the V60 at 3:30. 20 g, 300 ml, 92 °C, ceramic V60 02. The 50/70 split is the sweeter variant of the first 40% | https://hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-tetsu-kasuya |
| 2 | Medium | `02` Other shot styles, Turbo row | The study found lower pressure and coarser grinds gave more consistent shots; turbo comes from it | Cameron et al. (Matter, 2020) ran its baseline at 6 bar because 9 bar clogged at fine grinds on their setup. The headline finding is that EY peaks and then falls as grind gets finer, because flow becomes uneven. Their procedure: grind to the finest setting that still flows evenly, or downdose (20 g to 15 g, 40 g out, shots under about 15 s). Lower pressure raised EY and widened the usable grind range. "Turbo shot" as a named style was popularised later, with Decent machines credited | https://www.osti.gov/pages/servlets/purl/1973594, https://coffeegeek.com/opinions/history-technology/turbo-shot-espresso-a-detailed-exploration/ |
| 3 | Medium | `06` Baskets; `gear.json` `baskets.recommended_for_this_bank` | An 18 g precision basket matches the 18 g default; stock capacity unknown | Default dose of 18 g is unverified for the stock basket. A buyer of Rocket's 18 g basket (17-19 g) says it is larger than the Appartamento's tapered stock double, so the stock double probably holds less than 18 g. Require a headspace test before the first recommendation (see S2) | https://www.seattlecoffeegear.com/products/rocket-double-filter-basket-18g |
| 4 | Medium | `bean_glossary.json` `roast_words` | "medium" maps to medium and "city" to medium_light for every language | On Japanese labels, katakana ミディアム (Medium) sits inside 浅煎り (light) at some roasters, and シティ (City) is 中煎り at some and 深煎り at others. 中浅煎り (light-medium) and 極深煎り (very dark) are missing. Add katakana entries at low confidence (S12) | https://master--emgoto.netlify.app/japanese-coffee-roast-levels/ |
| 5 | Low | `03` §5; `kasuya_switch_hybrid` | Closed-valve phase at "a much lower temperature" | Valve open: 60 g bloom, then 60 g more, meanwhile cool the kettle to 70 °C. Close, pour 160 g at 70 °C, wait 10 s, open, drawdown ends about 3:00. 20 g / 280 g (1:14), 93 °C for the first 120 g, medium-fine | https://honestcoffeeguide.com/brew-recipes/tetsu-kasuya-hybrid-method/ |
| 6 | Low | `hoffmann_switch` | No steps | Valve closed from the start. Bloom 30-45 g, swirl, pour to 250 g. Stir both ways at 2:00, open at 2:15. 95 °C, medium grind, Sibarist or V60 02 paper | https://perfectdailygrind.com/2026/03/hybrid-coffee-brewers-making-comeback/ |
| 7 | Low | `rao_v60` step 3 `"t": "after"` | Vague | After the pour to 200 g, give a very gentle spin under 1 s. Start the last pour when the slurry is about 70% drained, then a gentle spin. Pour low with a near-vertical stream | https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao |
| 8 | Low | `05` PUB table; `gear.json` `water` | 2023: alkalinity 35 (7-66), hardness 43 (19-203) mg/L | The same PDF now reports Jan-Dec 2025: alkalinity 35 (7-68), total hardness 42.7 (7.24-191), Ca 15.5, Mg 0.42, Na 12.6, chloride 30 (<5-167), pH 8.0 (7.5-8.9), TDS 116 (63-542), total chlorine 2.27 (1.43-2.87), monochloramine 2.10 mg/L | https://www.pub.gov.sg/-/media/PUB/PDF/SG-Drinking-Water-Quality.pdf |
| 9 | Low | `05` SCA table, "Newer SCA standard" column | Calcium hardness 50-175 ppm; alkalinity 40-70; pH 6-8 | That column is the SCAE Water Chart: total hardness (not calcium) 50-175 ppm CaCO3, alkalinity 40-75 ppm, pH 6.5-8, conductivity below 3x alkalinity | https://brandconnect.gr/wp-content/uploads/2021/01/SCAE-water-chart-report.pdf |
| 10 | Low | `04` Agtron table | Second crack at about 47 shown in the Dark row; Dark is 40 and below | 47 falls in Medium-dark (41-50). Coffee Review's darker bands are Dark 35-40, Very Dark 25-34, Extreme-Dark under 25. Merging them into `dark` is fine for the app | https://www.coffeereview.com/darker-roasted-coffees-not-just-old-school-anymore/ |
| 11 | Low | `06` TCA presets table | "Brew temp (measured)" | WLL measured boiler pressure (about 1.0 to 1.35 bar). The temperatures appear as a chart per setting without a stated method. Label them "WLL chart values" and keep Kaffeemacher's finding that all presets ran below target | https://www.wholelattelove.com/blogs/reviews/rocket-espresso-appartamento-tca, https://kaffeemacher.de/en/blogs/coffee-knowledge/rocket-appartamento-tca |
| 12 | Low | `06` Hardware; `gear.json` `burrs.upgrades` | SSP upgrades available | Add a fit caveat: SSP MP Red Speed at 64.2 mm did not fit; SSP and Lebrew burrs at 63.9-64.0 mm did; pre-2020 SSPs probably won't | https://coffeechronicler.com/timemore-sculptor-review/ |
| 13 | Low | `06`; `gear.json` `retention_g` | Under 0.1 g | Usually within ±0.1-0.2 g, more when beans stick or popcorn | https://coffeechronicler.com/timemore-sculptor-review/ |
| 14 | Low | `gear.json` `rpm.espresso_default: 1200` | Presented as a default | The reviewer used fast RPM for espresso, but a 2025 update says lower RPM can also help espresso. No sourced default exists; log RPM and let the user choose | https://coffeechronicler.com/timemore-sculptor-review/ |
| 15 | Low | `06` "Sculptor 064 (non-S, turbo burrs, stepped)" | Stepped | Turbo burrs and no espresso capability are confirmed for the 064. "Stepped" is confirmed only for the 078. Drop "stepped" | https://completehomebarista.com/comparisons/timemore-sculptor-064s-grind-settings-for-espresso-and-filter/, https://eightouncecoffee.ca/blogs/news/everything-you-need-to-know-about-the-timemore-sculptor-grinder-series |
| 16 | Low | `02` Troubleshooting, "Too fresh" row | Grind finer to control flow meanwhile | Contradicts README rule 7: if aging speeds shots up, fresh coffee runs slower at the same setting. Clive's too-fresh article gives no flow direction, only harsh, astringent taste. Warn only and let the first shot decide grind | https://clivecoffee.com/blogs/learn/is-your-coffee-too-fresh |
| 17 | Low | `04` Rest table, Dark row | Peak 3-7 days | Sources conflict. Rao says dark, oily roasts need about a day and may taste rancid within a few days; Clive says darker roasts degas in 3-7 days. Show both; for oily dark roasts, move the peak earlier | https://www.scottrao.com/blog/restingbeans, https://clivecoffee.com/blogs/learn/is-your-coffee-too-fresh |
| 18 | Low | `04` Rest table, Ultra-light row cites Rao | 14-day minimum, 3-4 week peak | Rao says air roasts (including Loring) need 1-4 weeks and his own light air roasts peak at 1-2 weeks. The 3-4 week figure is Bean n Bean's advice for one Gesha. Keep it as roaster advice, not a class default | https://www.scottrao.com/blog/restingbeans |
| 19 | Low | `04` Density | Kenyan AA/AB/PB are screen-size grades | AA and AB are screen sizes; PB is peaberry, a bean-shape grade | General Kenyan grading convention (the bank's own cited source covers AA/AB) |
| 20 | Low | `02` Hedrick section | Aims for about 1:2.5 | Couldn't verify from the video. His written light-roast guide lands at about 1:2.8 (16 g to 45 g), shots near 60 s, 3 bar pre-infusion, on a Flair. That doesn't transfer directly to a 9 bar E61 | https://flairespresso.com/blogs/news/espresso-university-dial-in-light-roasted-coffee |
| 21 | Low | `01` Espresso EY 18-22% | Working range | Fine as a default band, but don't flag higher EY as an error. Decent's Blooming profile cites 24-30% EY; Rao's V60 targets 22-24.5% | https://decentespresso.com/profile_guide, https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao |
| 22 | Low | `02` Notes, first bullet | Cites d9143noja0cpe.cloudfront.net | Unidentifiable host. The claim is plausible; Kaffeemacher's below-target findings are a better citation | https://kaffeemacher.de/en/blogs/coffee-knowledge/rocket-appartamento-tca |

Verified as correct (no change needed): TCA official 0.9-1.2 bar and preset change by raising the lever before power-on (WLL); 20-30 min warm-up and 2-3 s pre-shot flush (SCG); 064S stepless, 16 numbers with 10 subdivisions, espresso marking 1-4, 800-1200 RPM, magnetic zero indicator (Coffee Chronicler, CHB, Eight Ounce); HCG range 235-1035 µm; Hoffmann 1-cup and Ultimate V60 schedules; Rao V60 20 g / 330 ml / 97 °C / 4:00-4:30; Hoffmann Switch 15 g / 250 g / 95 °C; SCAA 2009 water targets; Coffee Review Agtron bands 61-70 / 51-60 / 41-50; Decent Allongé at about 1:5 in 30-35 s.

---

## 3. Engine logic issues

Each fix has its JSON in S16 (espresso) or S17 (filter).

**E1. Modifiers assume the anchor coffee. (High)** `07` defines the anchor as "medium washed", but the user will calibrate on whatever bag is open. If the anchor is a natural, a later natural gets the +1 natural offset again; if the anchor shot was ground from frozen, every frozen bag gets +2 on top. Fix: store an `anchor_context` (roast class, process, altitude band, decaf, species, bean state, effective age, feed method, RPM, basket, dose, preset, flush level) and compute `offset = f(new bag) - f(anchor bag)`. `[heuristic]`

**E2. Channeling is checked after the grind rules. (High)** `02` says "apply the first matching rule", and the channeling row sits below "fast and sour". A channeled shot usually runs fast and tastes sour, so the engine will grind finer and make the channel worse. The JSON order has the same problem, and `choked` comes after `slow_bitter`. Fix: order is choked, channeling, roast defect, then the time/taste rules. Trigger channeling on the `sour_and_bitter` or `harsh` flag, `channeling_seen`, `spurts`, or `first_drip_s < 5`. `[consensus]` for prep-before-grind, `[heuristic]` for the triggers.

**E3. Two quadrants have no rule. (High)** Slow and sour, and fast and bitter, match nothing. Slow and sour is common when a grind is past the point where flow stays even: Cameron et al. found EY falls at very fine grinds. Fast and bitter usually means a channel, or a hot or dark coffee. Fix: slow + sour → check dose against basket and headspace, then 1-2 steps coarser, then one temperature level hotter. Fast + bitter or drying → puck-prep checklist, then one level cooler, then ratio -0.2. `[sourced direction: https://www.osti.gov/pages/servlets/purl/1973594]`, magnitudes `[heuristic]`.

**E4. The time window is fixed while the engine changes yield. (High)** "In window but sour" adds 0.25 to the ratio (about 4.5 g at 18 g), which adds about 2-3 s. The next shot can land above the window and trigger a coarser grind even though nothing about grind changed. Fix: compute the window from the actual yield: `window = [25, 30] + (yield_g - 2 * dose_g) / 2.0`, upper cap 36 s. Check: light at 45 g gives 29.5-34.5 s, close to the bank's 27-35; dark at 30.6 g gives 22.3-27.3 s. Rao advises avoiding espresso shots over 35 s (https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees). `[heuristic]`

**E5. "Dialed" requires the time window. (Medium)** README rule 1 says taste decides, but `dialed` only fires when taste is balanced and time is in the window. A balanced 38 s shot is never saved. Fix: save any shot the user rates balanced; record its time as the learned window centre for that bag. `[heuristic]`

**E6. The HX temperature model is too precise and misses the flush endpoint. (High)** The formula assumes 1 °C per flush second from a fixed 2.5 s base, adds only 1 s after 10 minutes idle, and outputs decimals such as "1.4 s". Classic HX technique is different. After idle, flush until the sputtering stops and the stream runs steady, then add seconds for a cooler shot (WLL: about 1 °F, roughly 0.5 °C, per extra second), then wait a fixed 30-45 s for rebound. Within 5 minutes of the last shot, flush about a quarter as much (https://www.home-barista.com/hx-love-manage-brew-temperature.html, https://www.wholelattelove.com/blogs/tech-tips/temperature-stability-on-a-heat-exchange-espresso-machine). Fix: three flush levels per preset (hot 0 s, standard 3 s, cool 6 s extra after the endpoint), a constant rebound wait, and no decimal temperatures unless a group thermometer is fitted. The "flush -1 s" step in `in_window_sour` is about 0.5 °C, too small to taste; replace it with one level. `[sourced technique]`; TCA magnitudes `[heuristic]`, since those sources describe HX machines at higher boiler pressure than the TCA's 1.0-1.35 bar.

**E7. Preset 4 is banned outright. (Low)** With presets running below target (Kaffeemacher), a very light roast that stays sour at preset 3 on the hot level after a 40+ minute warm-up may need preset 4 on the cool level. Allow it only under that condition. `[heuristic]`

**E8. Grinder sensitivity is linear, and the fast-flow offset looks too small. (Medium)** A constant `k` of 3 s per step ignores that espresso flow responds roughly exponentially to grind, and that the 5-8 s E61 fill time barely changes with grind. Fix: model `ln(time_s - first_drip_s) = a - b * setting_steps` with a prior `b = 0.13` per step (about 3 s per step around a 21 s flow phase, so it matches the old prior). Fit per bag, feed method and RPM using the median of pairwise slopes, shrunk toward the prior. Under this model the fast-flow mode needs about +6 steps (range +4 to +10) to reach 50 g in about 18 s, not +4. `[heuristic]`

**E9. Aging is counted twice and ignores the freezer and climate. (Medium)** `aged_28` and `aged_42` stack to -2 steps, and the learned drift prior (-1 step per 14 days after day 21) applies again. Fix: one aging function on effective age, where frozen days count as zero, scaled by a storage-temperature factor `1.5 ^ ((T - 21) / 10)` (1.44 at 30 °C). The factor comes from a Q10 of 1.5 for whole-bean degassing (Labuza 2001, via https://sca.coffee/sca-news/2012/02/15/what-is-the-shelf-life-of-roasted-coffee-a-literature-review-on-coffee-staling). Once a bag has 3+ shots spread over 7+ days, use its fitted slope. `[heuristic]`

**E10. Dose modifiers ignore the basket. (Medium)** Decaf +0.5 g, aged +0.5 g and "raise dose 0.5-1 g" can stack past the basket's capacity. Fix: clamp dose to the basket rating ±1 g. Clive advises staying within 1-2 g of the rating; Rao says to dose what the basket is rated for. Rao also says fines-heavy Ethiopians and decafs that choke even when ground coarser should get a lower dose (https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees, https://clivecoffee.com/blogs/learn/headspace-espressos-invisible-enemy). `[sourced]`

**E11. Roast class overlaps with altitude and process. (Low)** Roasters already roast dense, high-grown coffees lighter, so roast class (-2) plus altitude (-1) plus washed-high +0.5 °C counts density more than once. Rao argues that coffees roasted to similar degrees need only a grind change. Fix: halve the altitude grind offset when roast class comes from the label with confidence of 0.7 or more, and halve the process temperature and ratio nudges. `[heuristic]`, direction `[sourced: Rao 2024]`.

**E12. Taste tags mix strength and extraction. (Medium)** `fast_sour` fires on `weak` or `flat`, and `slow_bitter` fires on `strong`. `flat` can mean stale, under- or over-extracted. There are no tags for salty, drying, or vegetal. Fix: a two-axis taste input (extraction from sour to bitter, strength from weak to intense) plus flags. Feed only the extraction axis into the grind rules and the strength axis into ratio and dose (S1). `[heuristic]`

**E13. Filter step sizes are too small, and paper is missing from the anchor. (Medium)** ±3 steps is about 15 µm, roughly 2% of a 700 µm filter gap, which is below what most people can taste. In one test, paper alone moved total brew time from 2:03 to 2:43 at the same grind (https://vibrantcoffeeroasters.squarespace.com/blog/v60-filters). Fix: ±5 steps by default and ±10 when total time misses by more than 45 s. Store `filter_paper` with the anchor and re-anchor when it changes. `[heuristic]`, paper effect `[sourced]`.

**E14. Filter sourness also comes from strength. (Medium)** UC Davis panel data behind the 2024 SCA chart show sourness rises with TDS and falls with extraction, and sweetness is highest at low TDS and low extraction (https://sca.coffee/sca-news/25/issue-13/towards-a-new-brewing-chart). Batali et al. found 87, 90 and 93 °C drip brews tasted the same once TDS and extraction were matched (https://pmc.ncbi.nlm.nih.gov/articles/PMC7536440/). Fix: "sour + intense" in filter → lengthen ratio first (for example 1:15 to 1:16). Treat filter temperature as a substitute for grind: change grind first, and use temperature for defects. Rao suggests lowering temperature when a defect shows despite good extraction. `[sourced]`

**E15. Guardrails are missing. (Medium)** Add the following `[heuristic]`:
- Never recommend finer than `chirp_point + 0.3` when the chirp point is known.
- Don't learn from a shot taken after a water, basket, burr, feed, RPM, puck-screen or flow-control change.
- Don't update `b` from shots under 12 s or over 60 s.
- If two shots with identical inputs differ by more than 4 s, pause learning and show the prep checklist.
- Warn when warm-up is under 30 minutes.
- Weight the first shot of a session and milk-drink tastings at 0.5.

**E16. The glossary will misfire on substring matches. (High if matching is naive)** Nearly every bag says "store in a cool, dark place" (roast `dark`). Common phrases also hit other tokens:

| Phrase on the bag | False match |
|---|---|
| "away from light", "light body" | roast `light` |
| "French press" | roast `french` |
| "Italian espresso" | roast `italian` |
| "Ho Chi Minh City" | roast `city` |
| tasting note "cinnamon" | roast `very_light` |
| tasting note "honey" | honey process |
| "natural sweetness" | natural process |
| "brew guide", "cold brew" | filter intent |
| "one-way CO2 valve" | decaf (via the `co2` token) |
| "pear", "tea" | decaf (via the `ea` token) |

Fix: match roast and process words only within a labelled field or near a context word, use a stoplist, require whole-word matches, and require "decaf" nearby before accepting `ea`, `co2` or `sugarcane` (S12). `[heuristic]`

**E17. Scale auto-start corrupts the time convention. (Medium)** Many scales start their timer when weight first changes, which is the first drip, not lever-up. Every shot then reads 5-8 s fast against the bank's windows, and the engine grinds finer forever. Fix: store `timer_source` (`lever_up`, `first_drip`, `app`). When the source is `first_drip`, add the logged `first_drip_s` or a default of 7 s. `[heuristic]`

---

## 4. Gaps ranked by impact

| Rank | Gap | Impact | Why it matters for this app |
|---|---|---|---|
| G1 | Taste vocabulary and a calibration exercise | High | Every feedback step depends on the user labelling sour, bitter and drying correctly; untrained tasters often call acidity bitter |
| G2 | Basket rating, headspace test, dose-to-basket | High | The 18 g default may overfill the stock basket, so the first shot can fail before any modifier matters |
| G3 | HX temperature routine on the TCA (flush endpoint, rebound wait, thermometer) | High | It is the only fine temperature control between 4 coarse presets; the current model can't be followed at the machine |
| G4 | Milk drinks on an HX | High | Likely daily use in Singapore. Changes the ratio, roast choice, flush after steaming and how much a taste should count |
| G5 | Iced coffee (flash-brew pour-over, iced espresso, cold brew) | High | Probably a daily drink in Singapore's climate; needs its own ratios and grind offsets |
| G6 | Visual shot diagnostics (bottomless portafilter, first drip, blonding) | Medium | Gives the engine objective inputs that don't depend on taste skill |
| G7 | Timer and scale workflow | Medium | The TCA has no timer; scale auto-start breaks the lever-up convention (E17) |
| G8 | Filter paper, brewer choice, pour rate, complete recipe steps | Medium | Paper alone shifts drawdown by about 40 s; K hasn't picked a brewer yet |
| G9 | Maintenance that changes taste, and when to re-anchor | Medium | Rancid oil and burr cleaning shift taste and settings; Rocket advises against descaling |
| G10 | 064S specifics: seasoning, feed quirks, burr swaps, RPM logging | Medium | Settings drift during break-in; burr swaps invalidate every anchor |
| G11 | Bean factors: under-development vs under-extraction, fines-heavy coffees, variety | Medium | Stops the engine chasing grind on a roast defect it can't fix |
| G12 | Label parsing edge cases: date formats, Thai and Taiwanese calendars, JP/CN roast words | Medium | A wrong roast date or roast class poisons rest checks and baselines |
| G13 | Water: Singapore tap vs Rao/SCAE targets, magnesium, chloramine, no RO in the TCA | Medium | Confirms the default and prevents a machine fault from RO or distilled water |
| G14 | Climate and storage: warm-storage aging, freezing in humidity | Medium | Aging and condensation run differently at 28-32 °C than in the published guides |
| G15 | E61 lever behaviour and flow-control paddles | Medium | The user may try "mid-lever pre-infusion" (little effect on a tank machine) or buy a paddle (new anchor) |
| G16 | Refractometer and TDS support | Low | Optional field; separates strength from extraction for advanced users |
| G17 | Hot AeroPress recipe | Low | Only if K buys one; JSON template included in S17 |
| G18 | Singapore roasters and label habits | Low | Per-roaster priors learned from logs work better than hardcoded lists; the sources I found are dated |
| G19 | Allongé mode (up to 1:5 in about 30 s) for very light roasts | Low | Rao lists it as an option for very light roasts; add as a third mode later |

---

## 5. Supplements

Each block names its target file. Markdown is ready to paste; JSON blocks are valid on their own and say whether they replace or add keys.

### S1. Taste input and calibration (new file `10-tasting-and-feedback.md`; `data/schemas.json`)

```markdown
# 10. Tasting and feedback

## What to ask after each shot or brew

Two sliders and a few flags. Don't show a list of ten tags.

1. Extraction: Very sour (-2), A bit sour (-1), Balanced (0), A bit bitter (+1), Very bitter (+2).
2. Strength: Weak (-2) to Intense (+2).
3. Flags: sour_and_bitter, drying, vegetal, harsh.
4. Optional: sweetness 0-3.

The extraction score drives grind, ratio and temperature. The strength score drives ratio and dose. Flags trigger the prep checklist or the roast-defect note. `[heuristic]`

## Telling the tastes apart (help text in the app)

| Label | When you notice it | What it feels like | Engine reads it as |
|---|---|---|---|
| Sour | Immediately, front of the mouth | Mouth-watering, lemony, short finish | Under-extracted `[sourced: https://clivecoffee.com/blogs/learn/dialing-in-espresso-by-taste]` |
| Salty, savoury, thin | Early | Brothy, hollow, no sweetness | Under-extracted `[sourced: https://www.baristahustle.com/?p=806]` |
| Bitter | Late, after swallowing | Lingers at the back of the tongue | Over-extracted `[sourced: Clive, above]` |
| Drying (astringent) | During and after | A texture, not a taste: gums feel dry and chalky, like black tea steeped too long | Check channeling first, then over-extraction, then roast `[sourced: https://www.scottrao.com/blog/2019/5/16/was-it-the-green-the-roast-the-extraction]` |
| Vegetal, grassy, raw peanut | Throughout, barely changes with extraction | Green, hay-like | Possible underdeveloped roast or green defect; stop chasing grind after 2 tries `[sourced: Rao, above]` |

Why this matters: in O'Mahony et al. (1979), 13.3% of responses to citric acid called it "bitter" and 7.7% of responses to quinine called it "sour". The common error, calling acidity bitter, pushes the engine coarser when it should go finer. `[sourced: https://pages.uoregon.edu/chendon/coffee_literature/old_literature/1979%20Chem.%20Sens.%20Flavour,%20The%20misuse%20of%20%22sour%22%20and%20%22bitter%22.pdf]`

## Tasting rules

- Stir the espresso and taste at about 50-60 °C. `[consensus]`
- For milk drinks, taste a spoonful of the straight shot before adding milk, or the engine weights the rating at 0.5. `[heuristic]`
- Filter: sourness rises with strength (TDS) and falls with extraction; sweetness is highest at low TDS and low extraction. If a filter cup is sour and intense, lengthen the ratio before grinding finer. `[sourced: https://sca.coffee/sca-news/25/issue-13/towards-a-new-brewing-chart]`
- Filter temperature works through extraction. With TDS and extraction matched, 87, 90 and 93 °C drip brews tasted the same. `[sourced: https://pmc.ncbi.nlm.nih.gov/articles/PMC7536440/]`
- If the extraction score flips sign after a 1-2 step grind change with nothing else changed, treat the earlier label as unreliable and prompt calibration exercise A. `[heuristic]`

## Calibration exercises (onboarding, then every 2-3 months)

A. Three-shot ladder, 15 minutes `[heuristic, adapted from Barista Hustle]`
1. One coffee, same dose and grind. Stop shots at 1:1.5, 1:2.5 and 1:3.5 (27 g, 45 g, 63 g for 18 g).
2. Add hot water to the first two until all three weigh the same, so strength roughly matches.
3. Taste blind in random order. The short shot is the user's sour reference; the long one is the bitter and drying reference.
Barista Hustle's full version uses seven shots in 4 g yield steps, diluted to equal strength and grouped into five extraction levels. `[sourced: https://baristahustle.com/?p=1997]`

B. Reference cups, 5 minutes `[heuristic]`
- Sour: about 1 tsp lemon juice in 200 ml water.
- Bitter: tonic water, left to go flat (quinine).
- Drying: black tea steeped 10 minutes.
The user labels them blind. Store the accuracy. If sour and bitter are swapped, show the help table on every taste prompt.

C. Strength ladder `[heuristic]`
Split one shot. Add 15 g water to half. This teaches weak vs intense apart from extraction.
```

`data/schemas.json`: add to `$defs`, and replace `taste` in `ShotLog` and `BrewLog` with `{"$ref": "#/$defs/Taste"}`. Keep the old `TasteTag` enum for migration.

```json
{
  "Taste": {
    "type": "object",
    "properties": {
      "extraction": { "type": "integer", "minimum": -2, "maximum": 2, "description": "-2 very sour, 0 balanced, +2 very bitter" },
      "strength": { "type": "integer", "minimum": -2, "maximum": 2, "description": "-2 weak, +2 intense" },
      "flags": { "type": "array", "items": { "enum": ["sour_and_bitter", "drying", "vegetal", "harsh", "salty", "stale"] } },
      "sweetness": { "type": ["integer", "null"], "minimum": 0, "maximum": 3 },
      "tasted_in": { "enum": ["straight", "milk", "iced"] },
      "calibrated_user": { "type": "boolean" }
    },
    "required": ["extraction", "strength"]
  }
}
```

### S2. Baskets and headspace (`02` Puck prep; `06` Baskets; `data/gear.json`)

```markdown
## Baskets and dose

- Dose to the basket rating, within ±1 g. Clive advises staying within 1-2 g of the stamped size; underfilling by a lot (10 g in an 18 g basket) causes heavy channeling. Rao says to dose what the basket is rated for. `[sourced: https://clivecoffee.com/blogs/learn/headspace-espressos-invisible-enemy, https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees]`
- Headspace test: tamp, put a clean coin of about 2 mm on the puck, lock the portafilter in without brewing, remove. A slight imprint means the fill is right; a deep imprint means too much coffee; no mark means more headspace than needed. Barista Hustle suggests about 2 mm and notes no evidence that an exact 1-2 mm is optimal. On some groups the shower-screen screw head adds about 2 mm. `[sourced: https://www.baristahustle.com/?p=245568]`
- Effect sizes: in tests Barista Hustle cites, more headspace gave a slightly higher and more consistent extraction; reducing headspace with spacers lowered EY by 0.5-1.5%. `[sourced: same]`
- K's TCA: Rocket doesn't publish the stock basket sizes. One buyer says Rocket's separately sold 18 g basket is larger than the Appartamento's tapered stock double. Onboarding asks for the stamped size; if there is none, run the coin test at 16, 17 and 18 g and store the largest that passes. `[sourced anecdote: https://www.seattlecoffeegear.com/products/rocket-double-filter-basket-18g; heuristic flow]`
- A puck screen takes up its own thickness in headspace (Clive's example is 1.85 mm). Re-run the coin test after adding one. `[sourced: Clive headspace article]`
- Precision baskets (VST, IMS, Weber, Sworksdesign) have straight walls and tighter hole tolerances, and come in rated sizes such as 15, 18, 20, 22 and 25 g. `[consensus]`
- Changing basket model or size changes puck depth and resistance. Treat it as a re-anchor event. As a starting rule, a larger dose in a larger basket at the same ratio needs a slightly coarser setting. `[heuristic]`
- Suggested setup: an 18 g precision basket for daily and milk drinks, and a 20 g basket at 19-20 g as an option for light roasts. `[heuristic]`
```

`data/gear.json`: replace `machine.baskets`.

```json
{
  "baskets": {
    "included": ["single", "double", "blind"],
    "stock_double_rated_g": null,
    "stock_double_note": "Unpublished. One buyer reports the stock double is tapered and smaller than Rocket's 18 g basket.",
    "user_baskets": [
      { "id": "stock_double", "rated_g": null, "max_dose_passing_coin_test_g": null, "precision": false }
    ],
    "dose_limits_vs_rating_g": [-1, 1],
    "headspace_test_required_before_first_recommendation": true,
    "tag": "sourced_anecdote_heuristic"
  }
}
```

### S3. HX temperature routine on the TCA (`06` Warm-up and cooling flush; JSON in S16)

```markdown
## Temperature routine (heat exchanger)

The water in the heat exchanger overheats while the machine idles. The routine below gives repeatable temperatures; the preset picks the range and the flush picks the point within it.

1. Idle 10-15 minutes or more, or just steamed: flush until the sputtering and hissing stop and the stream runs steady. `[sourced: https://www.home-barista.com/hx-love-manage-brew-temperature.html]`
2. For a cooler shot, keep flushing past that point. WLL estimates about 1 °F (roughly 0.5 °C) per extra second. `[sourced: https://www.wholelattelove.com/blogs/tech-tips/temperature-stability-on-a-heat-exchange-espresso-machine]`
3. Wait 30-45 s before lever up and keep the wait the same every shot. Grind and prep during the wait. `[sourced: both pages above]`
4. If a shot was pulled in the last 5 minutes, flush about a quarter as much. `[sourced: home-barista HX guide]`

The app shows three levels per preset, ordered from cool to hot `[heuristic]`:

| Level | Extra flush after the stream steadies | Rough effect |
|---|---|---|
| Hot | 0 s | Preset nominal +1.5 °C |
| Standard | 3 s | Preset nominal |
| Cool | 6 s | Preset nominal -1.5 °C |

Four presets times three levels gives 12 ordered temperature states. The engine moves one state at a time and never shows decimal degrees unless a group thermometer is fitted.

TCA caveats:
- The flush numbers above come from HX machines run at higher boiler pressure. The TCA ran at about 1.0-1.35 bar in WLL's test, so expect less flashing at presets 1-2. Magnitudes are unverified on this machine. `[heuristic]`
- Kaffeemacher needed more than 42 minutes of warm-up and still measured all presets below target. Warn if warm-up is under 30 minutes, and treat the first shot of a session as less reliable. `[sourced: https://kaffeemacher.de/en/blogs/coffee-knowledge/rocket-appartamento-tca]`
- After milk drinks, use step 1 (full flush to a steady stream). Better still, pull the shot first and steam second; an HX can do both at once. `[consensus]`

Group thermometer: an E61 thermometer fitted at the top of the group gives a number to log. The gap between the reading and the real brew temperature differs by machine, so the app should learn the user's preferred reading by taste instead of applying a fixed offset. `[consensus]` (home-barista has Appartamento-specific threads on this, seen in search but not readable here: https://www.home-barista.com/espresso-machines/eric-e61-thermometer-flushing-on-rocket-appartamento-temperature-questions-t49508.html)
```

### S4. Milk drinks (new file `11-milk-and-iced.md`; JSON in S16)

```markdown
# 11. Milk and iced drinks

## Espresso for milk

- Roast: medium to darker roasts usually suit milk. Light-roast acidity often reads as sour in milk and delicate florals get lost. Lighter roasts tend to pair better with oat milk than with dairy. `[sourced: https://perfectdailygrind.com/2023/01/how-do-you-roast-coffee-for-milk/]`
- Dial in the shot as usual, then shorten the ratio for milk: 1:1.6-2.0 gives more intensity per gram of milk. `[heuristic]`
- Light roast in milk: keep 1:2.0-2.3, use the hot temperature level, and warn that floral notes may not survive. `[heuristic]`

| Drink | Shot (18 g) | Milk | Milk temp | Tag |
|---|---|---|---|---|
| Flat white | 1:1.6-2.0 (29-36 g) | 100-130 g, thin foam | 55-60 °C | `[heuristic]` |
| Latte | 1:1.8-2.2 | 180-240 g, thin foam | 55-62 °C | `[heuristic]` |
| Cappuccino | 1:1.8-2.2 | 100-130 g, thicker foam | 55-60 °C | `[heuristic]` |

## Steaming on the TCA

- Serve at 55-60 °C; above 70 °C scalds. A probe thermometer lags, so expect the milk to end 2-3 °C hotter than the reading when you shut the valve. `[sourced: https://www.baristahustle.com/?p=2979]`
- WLL heated 5 oz (about 150 ml) of fridge-cold milk to 140 °F (60 °C) in 19 s at the second-lowest setting. The lowest setting still rolled the milk, and most users will steam at the 1.1 bar setting or higher. If a dark roast calls for preset 1, warn that steaming will be slower. `[sourced: https://www.wholelattelove.com/blogs/reviews/rocket-espresso-appartamento-tca]`
- Technique: purge the wand before and after. Use cold milk in a cold pitcher filled to just below the spout. Stretch with the tip at the surface for 3-5 s for flat whites and lattes and longer for cappuccino, then sink the tip to spin the milk until it reaches temperature. Wipe and purge. `[consensus]`
- After steaming, the next shot gets the full flush (S3 step 1). WLL also advises flushing to cool the heat exchanger after several milk drinks at the hottest setting. `[sourced: WLL review]`

## Logging

`drink_type` (straight, flat_white, latte, cappuccino, iced_latte, iced_americano) is stored on every shot. Tastes rated through milk count at weight 0.5 in learning. `[heuristic]`
```

### S5. Iced coffee for Singapore (`11-milk-and-iced.md`; JSON in S17)

```markdown
## Iced filter (Japanese style, brewed hot onto ice)

- Brew hot coffee straight onto ice. The ice is 35-50% of total water, the total ratio is about 1:14-1:16.7, and the grind is finer than the hot recipe because less hot water passes through the bed.
- CoffeeGeek's version: 35 g coffee, 250 ml water at 96 °C, 250 g ice (1:14 total, 1:7 to the hot water), pour slower than 5 g/s, one step finer than the usual paper-filter grind. `[sourced: https://coffeegeek.com/guides/howtos/japanese-iced-coffee-how-to]`
- Blue Bottle's version: 20-27 g coffee, 200 g hot water at 93-99 °C, about 75 g ice in the carafe, total brew 1:45-2:15. `[sourced: https://bluebottlecoffee.com/ca/eng/brew-guides/hot-over-ice]`
- App default: 25 g coffee, 225 g hot water at the roast's filter temperature, 150 g ice (40% ice, 1:15 total). Filter anchor -5 steps; target total 2:00-2:45. `[heuristic]`

## Iced AeroPress (Hoffmann)

22 g coffee, finer than for pour-over. 160 g ice in the server. 240 g water just off the boil. Insert the plunger a few mm, steep 4:00, swirl, wait 30 s, press gently. Swirl to melt the ice and serve over fresh ice. `[sourced, secondary transcription: https://aeroprecipe.com/recipes/james-hoffmann-iced-aeropress]`

## Cold brew

1:12 by weight (83 g per litre). Coarse grind (0.8-1.2 mm; about 14-16 on the 064S by the chart range). Steep 8-12 h in the fridge and filter through paper. The ratio already allows for ice. `[sourced: https://samplecoffee.com.au/brewguides/cold-brew-coffee]` In Singapore, steep in the fridge rather than on the counter. `[heuristic]`

## Iced espresso drinks

| Drink | Build | Tag |
|---|---|---|
| Iced latte | 18 g in, 27-36 g out, pulled onto 100-150 g ice, then 150-200 g cold milk | `[heuristic]` |
| Iced americano | Double shot onto 100-150 g ice plus 120-180 g cold water | `[heuristic]` |

Ice dilutes and mutes the drink, so shorter ratios and medium or darker roasts usually hold up better. Judge extraction from the hot shot or hot brew before it meets ice. `[heuristic]`
```

### S6. Visual shot diagnostics (`02` new section after Timing; `data/schemas.json`)

```markdown
## What to watch during the shot

A 58 mm bottomless portafilter for the E61 is the cheapest diagnostic upgrade. With the stock spouted portafilter, the user can still log first-drip time and whether the two streams match. `[consensus]`

| Cue | Likely meaning | Engine action |
|---|---|---|
| First drops 7-10 s after lever up, spread across the basket | Normal E61 fill | None `[sourced: bank 02, home-barista]` |
| First drops under 5 s, or from one spot | Channel, or grind far too coarse | Channeling rule `[sourced, low confidence: bank 02]` |
| Spurts or a fine spray | Channel or pinhole: uneven distribution, tapping, poor levelling, high pressure | Prep checklist; don't change grind `[sourced: https://www.home-barista.com/naked-extraction-common-problems.html]` |
| One side blonds early while the other stays dark | Side channel: tilted tamp or knocking the basket | Level the tamp `[sourced: same]` |
| Whole stream blonds by about 15 s and gushes | Too coarse, too hot, or no cooling flush | Finer, or flush `[sourced: same]` |
| A steady cone forms by about 12 s | Normal | None `[sourced: same]` |
| Crema thick or thin | Depends on freshness, roast and robusta content more than extraction | Don't use as an extraction signal `[consensus]` |

ShotLog fields: `first_drip_s`, `spurts`, `uneven_side`, `early_blond_s`, `shot_video_uri` (optional). The user taps cues while watching. The engine uses them only for the channeling rule, never for grind direction. `[heuristic]`
```

### S7. Timer and scale workflow (`02` Timing a shot)

```markdown
## Timing without a shot timer

- The TCA has no shot timer. Use a scale with 0.1 g resolution and a timer under the cup, or the app's own timer. `[consensus]`
- Many scales auto-start their timer when weight first changes, which is the first drip and not lever up. That drops the 5-8 s E61 fill, so every shot looks fast against this bank's windows. Store `timer_source` as `lever_up`, `first_drip` or `app`. When it is `first_drip`, add `first_drip_s` (default 7 s) before comparing to the window. `[heuristic]`
- App timer: one big button pressed with lever up, a second tap at first drip (records `first_drip_s`), stop at lever down. Optional later: start on the vibration-pump sound through the microphone. Test that before relying on it. `[heuristic]`
- A scale that shows flow in g/s gives the late-shot flow rate used by the time-window model (S16). `[heuristic]`
```

### S8. Filter: brewer choice, paper, pour rate (`03`; JSON in S17)

```markdown
## Brewer for K (consistency first)

Recommendation: a Hario Switch 02 with V60 02 papers. Open, it brews as a V60; closed, it brews as immersion, which depends less on pour technique. It runs the Hoffmann Switch, the Kasuya hybrid and every V60 recipe in this bank. Add a plastic V60 02 later for percolation work; Hoffmann and Rao both prefer plastic for heat retention. `[heuristic, reviewer judgment; plastic preference sourced: https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao]`

Other options:
- Kalita Wave and other flat-bottom brewers give more uniform cups with clarity, but the stainless Wave is the least predictable because its filter can drag down and block a drain hole. Coffee Chronicler recommends the V60 over the Kalita for beginners. `[sourced: https://coffeechronicler.com/hario-v60-vs-kalita-wave/]`
- Origami, Orea and April work like flat-bottom brewers with their own papers. Treat each brewer and paper pair as its own anchor. `[heuristic]`

## Paper

Pick one paper and keep it. In one roaster's test at a fixed grind (Comandante, 24 clicks), total brew time was 2:41 with Hario tabbed, 2:43 with Cafec Traditional, 2:40 with Cafec Abaca brown, 2:36 with Cafec T-90, 2:29 with Cafec Abaca white and 2:03 with Sibarist. `[sourced, single test: https://vibrantcoffeeroasters.squarespace.com/blog/v60-filters]` A paper change is a re-anchor event. A home-barista thread title reports a thinner revision of Hario tabbed papers changing brews (not readable here). `[sourced, title only: https://www.home-barista.com/brewing/new-thinner-hario-v2-tabbed-dramatic-change-to-brew-help-t94074.html]`

## Pouring

- Pour rate: Hoffmann's 1-cup recipe pours 50 g in 10-15 s (about 3-5 g/s); the Ultimate V60 pours 240 g, then 200 g, in 30 s each (about 7-8 g/s). Default 4-6 g/s for single cups. `[sourced, derived from the recipe timings]`
- Pour low with a steady stream and a constant kettle height. `[sourced: Rao, Hario UK]`
- Bloom with 2-3x the dose for 30-45 s, swirled so all grounds are wet. `[sourced: https://www.hario-usa.com/blogs/recipes-and-more-from-friends/james-hoffmann-uitimate-v60-technique]`
- Keep the agitation pattern (swirls, spins, stirs) fixed per recipe. Barista Hustle reports the Rao spin did not significantly change extraction, but it flattens the bed. `[sourced: bank 03]`
- Temperatures in this bank are kettle setpoints, not slurry temperatures. `[heuristic]`

## Rao's filter rules

Use the finest grind that doesn't taste astringent. Start too coarse rather than too fine, because clogged brews are hard to read. Target TDS is 1.3-1.4%. `[sourced: https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees]`

## Bypass

If a brew is clean but too strong, add hot water after brewing instead of changing grind. `[sourced: Kasuya hybrid tip, https://honestcoffeeguide.com/brew-recipes/tetsu-kasuya-hybrid-method/]`
```

### S9. Maintenance that changes taste (new file `12-maintenance.md`; `data/gear.json`)

```markdown
# 12. Maintenance

| Task | Interval | Why | Source |
|---|---|---|---|
| Water backflush, 2-3 cycles of 10 s | After every session | Clears oil and grounds from the group | `[sourced: https://clivecoffee.com/blogs/learn/how-often-should-you-backflush-your-espresso-machine]` |
| Detergent backflush (about 10 cycles of 10 s on and off, then 5-6 water cycles) | Clive: every 1-2 months on an E61, because detergent strips the cam lubricant. SCG: weekly | Old coffee oil turns rancid and adds a bitter, ashy edge | Clive above; `[sourced: https://www.seattlecoffeegear.com/pages/product-resources/rocket-espresso-appartamento-tca-espresso-machine-product-guide]` |
| Soak shower screen and dispersion plate (15-20 min) | Monthly | Buildup causes uneven flow and channeling | Clive above |
| Group gasket | Replace when it leaks, or when the portafilter has to turn much further than before | Seal and headspace change | `[consensus]` |
| Descaling | Don't. Rocket advises against it because descalers can corrode internal parts and are hard to rinse out | Use filtered water instead | `[sourced: Rocket manual (Boxer model), https://manualslib.mx/manual/923736/Rocket-Boxer.html?page=52]` |
| Grinder: brush the chute and burr faces | Weekly with daily use | Old fines go stale and shift flow | `[consensus]` |
| Grinder: full burr clean | Every 2-3 months, or after oily or flavoured beans | Oil and fines buildup | `[consensus]`; avoid rice, which can damage burrs `[sourced: https://completehomebarista.com/faqs/equipment/grinders/grinder-break-in-period/]` |

App rules `[heuristic]`:
- Detergent backflush interval: default 4 weeks for daily users (between the two sources), with a reminder.
- Flag the first 2 shots after a detergent backflush or shower-screen soak as post-maintenance, and don't learn from them.
- A full burr clean or reassembly triggers a re-anchor prompt (the bank already says this; make it a hard step).
- Never suggest distilled or RO water in the TCA. Rocket warns that distilled water may lack the conductivity the machine's electronics need, which affects the boiler auto-fill. `[sourced: Rocket manual above]`
```

### S10. 064S specifics (`06` Timemore Sculptor 064S)

```markdown
## Break-in, feeding and burr changes

- Seasoning: Rao uses about 6 kg in roughly 500 g batches at a setting between pour-over and espresso. Complete Home Barista gives 1-5 lb (450-2,250 g) as typical, with settings drifting finer and fines dropping as the burrs break in. `[sourced: https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees, https://completehomebarista.com/faqs/equipment/grinders/grinder-break-in-period/]`
- App: track `kg_through_burrs` from logged doses. Below 3 kg, expect anchor drift toward finer, prompt a re-anchor check every 500 g, and treat the sensitivity fit as noisy. `[heuristic]`
- Feeding: an owner reports the maker recommends starting the motor before adding beans. Beans can hang up in the hopper and need a nudge. Popcorning can throw beans back up, so don't run it with the lid half open. `[sourced: https://beesbuzz.biz/3911, https://coffeechronicler.com/timemore-sculptor-review/]`
- Burr swaps: 63.9-64.0 mm SSP and Lebrew burrs fit; the 64.2 mm SSP MP Red Speed did not. Access takes 6 screws. `[sourced: Coffee Chronicler]` Lower-fines burrs need a much finer setting for the same puck resistance, because the finest 10% of particles (D10) drives resistance more than the median does. Any burr swap is a full re-anchor. `[sourced: https://www.baristahustle.com/?p=350279]`
- RPM: no sourced default for espresso. Log it and offer a one-bag test at 900 vs 1200 RPM with everything else fixed. `[sourced uncertainty: Coffee Chronicler 2025 update; heuristic test]`
- Retention is usually ±0.1-0.2 g. If output weighs more than 0.3 g less than input on 3 shots in a row, prompt a check for stuck beans. `[sourced range; heuristic rule]`
- Alignment: I found no 064S-specific alignment data (the home-barista threads weren't readable). Don't model it. Suspect it only when shots channel at fine settings despite good prep and a clean headspace test. `[heuristic]`
```

### S11. Bean factors (`04`)

```markdown
## Roast defect or extraction?

| Clue | Under-extraction | Underdeveloped roast |
|---|---|---|
| Typical words | Sour, salty, thin, short finish | Grassy, hay, raw peanut, vegetal, papery |
| Goes away when extraction rises (finer, hotter, longer ratio) | Yes | No; bitterness or dryness appears while the green notes stay |
| Astringency | Rare | Common, along with channeling and underripe cherry |

Rao's test for astringency: rule out channeling first, then compare against a darker roast of the same coffee; if it is still astringent, suspect underripe cherry. He links vegetal flavours to underdevelopment, and also to some wet-hulled green and poor water. `[sourced: https://www.scottrao.com/blog/2019/5/16/was-it-the-green-the-roast-the-extraction]` Barista Hustle lists nutty, vegetal, grassy, salty and savoury among under-extraction flavours, so the overlap is real. `[sourced: https://www.baristahustle.com/?p=806]`

Engine rule: if the `vegetal` flag shows on 2 shots in a row after extraction was raised, stop grind changes, mark `roast_defect_suspected`, and suggest a shorter ratio or a slightly cooler level to mute it. Rao suggests lower temperature when a defect shows despite good extraction. `[heuristic; direction sourced: https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees]`

## Coffees that choke

Some Ethiopians and decafs produce many fines and choke even after the user grinds coarser. Drop the dose by 1 g before going coarser again. `[sourced: Rao 2024, above]`

## Variety, peaberry, screen size

Store `variety`, `peaberry` and `screen_size` when printed. I found no reliable direction for any of them that is independent of roast level and density, so they get no prior modifier. After 3 or more dialed bags share a variety, the learning layer may fit a per-variety offset. Rao's position supports this: coffees roasted to similar degrees need only a grind change. `[heuristic; Rao 2024]`

## Opened bags

A one-way valve lets CO2 out; it doesn't keep oxygen away once the bag is opened. Squeeze the air out and reseal. In Greater Goods' tests reported by Clive, degradation became noticeable at 2% or more oxygen, and nitrogen-flushed bags held up for 90 days unopened. Track `open_date` and count staling from it. `[sourced: https://clivecoffee.com/blogs/learn/is-your-coffee-too-fresh]`
```

### S12. Label parsing edge cases (`08`; `data/bean_glossary.json`)

```markdown
## Dates

- Default day-month order for Singapore, Malaysia, Indonesia, Thailand and Vietnam labels. Japan, China, Taiwan and Korea use year-month-day. US and Philippine labels often use month-day. If both numbers are 12 or less and the order isn't certain, ask the user. `[heuristic]`
- Thai labels may use the Buddhist Era year: subtract 543 (2569 = 2026). Taiwanese labels may use the Minguo year: add 1911 (115 = 2026). `[consensus]`
- Reject a roast date in the future or more than 365 days old, and ask. `[heuristic]`

## Roast words

- Japanese roasters often use an 8-level scale, but they map it to 浅煎り / 中煎り / 深煎り differently. At one roaster ミディアム (Medium) is 浅煎り (light); at another シティ (City) counts as 深煎り. Read katakana roast names at confidence 0.4 and prefer the kanji term when both are printed. `[sourced: https://master--emgoto.netlify.app/japanese-coffee-roast-levels/]`
- Match roast and process words only inside a labelled field or next to a context word ("roast", 焙煎, 烘焙, คั่ว, sangrai, rang). Apply the stoplist in `bean_glossary.json`. `[heuristic]`

## Singapore roasters

Build per-roaster priors (roast-level calibration, rest advice, recipe) from the user's corrections instead of hardcoding a list. Two data points from a 2020 guide: Apartment Coffee focuses on light roasts served as filter, and Liberty Coffee roasts on a Loring. Rao notes air roasts, including Loring, may need 1-4 weeks of rest. `[sourced, dated: https://sprudge.com/the-sprudge-coffee-guide-to-singapore-142538.html, https://www.scottrao.com/blog/restingbeans]`
```

`data/bean_glossary.json`: add these top-level keys.

```json
{
  "roast_words_ja_katakana": {
    "ライト": "very_light",
    "シナモン": "very_light",
    "ミディアム": "medium_light",
    "ハイ": "medium_light",
    "シティ": "medium",
    "フルシティ": "medium_dark",
    "フレンチ": "dark",
    "イタリアン": "dark",
    "中浅煎り": "medium_light",
    "極深煎り": "dark",
    "confidence": 0.4,
    "note": "Japanese roasters map the 8-level names to light/medium/dark inconsistently. Prefer kanji terms when printed.",
    "tag": "sourced_mapping_low_confidence"
  },
  "roast_words_zh_additions": {
    "light": ["浅烘", "浅烘焙", "淺烘", "淺烘焙"],
    "medium_light": ["中浅烘", "中淺烘"],
    "medium": ["中烘", "中烘焙"],
    "medium_dark": ["中深烘", "中深烘焙"],
    "dark": ["深烘", "深烘焙"],
    "tag": "heuristic"
  },
  "matching_rules": {
    "whole_word_only": true,
    "roast_context_words": ["roast", "roasted", "roast level", "焙煎", "焙煎度", "烘焙", "烘焙度", "คั่ว", "sangrai", "rang"],
    "context_window_chars": 25,
    "stoplist_phrases": ["cool dark place", "cool, dark place", "dark place", "away from light", "away from sunlight", "light body", "light-bodied", "french press", "italian espresso", "cold brew", "brew guide", "brew ratio", "natural sweetness", "naturally sweet", "one-way valve", "co2 valve", "degassing valve", "city of", "ho chi minh city"],
    "require_nearby_for_decaf": { "tokens": ["ea", "co2", "sugarcane"], "needs_one_of": ["decaf", "decaffeinated", "decaffeination"] },
    "honey_process_requires": ["process", "processed", "processing", "honey process"],
    "cinnamon_roast_requires_next_word": "roast",
    "tag": "heuristic"
  },
  "date_rules": {
    "default_order_by_market": { "SG": "DMY", "MY": "DMY", "ID": "DMY", "TH": "DMY", "VN": "DMY", "PH": "MDY", "US": "MDY", "JP": "YMD", "CN": "YMD", "TW": "YMD", "KR": "YMD" },
    "ask_if_both_parts_le_12_and_order_uncertain": true,
    "thai_buddhist_era_offset": 543,
    "thai_be_year_range": [2560, 2600],
    "taiwan_minguo_offset": 1911,
    "taiwan_minguo_year_range": [100, 130],
    "reject_if_future": true,
    "reject_if_older_than_days": 365,
    "tag": "heuristic"
  }
}
```

### S13. Water (`05`; `data/gear.json`)

```markdown
## Singapore tap against the targets (PUB, Jan-Dec 2025)

| Parameter | PUB average (range) | SCAA 2009 | SCAE chart | Rao | Verdict |
|---|---|---|---|---|---|
| Alkalinity, ppm CaCO3 | 35 (7-68) | 40 | 40-75 | 30-50 (prefers 30) | Good |
| Total hardness, ppm CaCO3 | 42.7 (7.24-191) | Ca hardness 17-85 | 50-175 | 30-100 | Good to slightly soft |
| pH | 8.0 (7.5-8.9) | 6.5-7.5 | 6.5-8 | - | High end |
| Total chlorine, mg/L | 2.27 (mostly monochloramine 2.10) | 0 | - | - | Must remove |
| Magnesium, mg/L | 0.42 | - | - | - | Very low |

Sources: `[sourced: https://www.pub.gov.sg/-/media/PUB/PDF/SG-Drinking-Water-Quality.pdf, https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf, https://brandconnect.gr/wp-content/uploads/2021/01/SCAE-water-chart-report.pdf, https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees]`

Rules:
- Carbon-filtered Singapore tap water is a sound default for both espresso and filter. Its averages sit inside Rao's ranges. `[sourced numbers; heuristic verdict]`
- Hardness ranges down to about 7 mg/L on some samples. SCA's 25 Magazine notes sensory reports of under-extraction below about 40 ppm hardness, while experiments found little extraction effect between 20 and 250 ppm. If filter coffee suddenly tastes thin, test GH/KH before regrinding. `[sourced: https://sca.coffee/sca-news/25/issue-9/english/water-and-coffee-acidity-how-to-adapt-your-water-for-different-extraction-methods-25-magazine-issue-9]`
- Espresso tolerates more alkalinity than filter (the proposed espresso safe zone reaches about 150 ppm) because of its short ratio. `[sourced: same]`
- Magnesium is almost absent. Hendon's research links higher magnesium to more extraction and better taste. A magnesium-based mineral recipe on distilled water is a valid filter-only experiment; never put it in the TCA's tank. `[sourced: https://m.phys.org/news/2014-06-science-coffee.html; machine rule from Rocket manual, S9]`
- Chloramine at about 2 mg/L needs carbon contact time. Use a carbon block or catalytic carbon rather than a fast-pour pitcher. `[heuristic]`
```

`data/gear.json`: replace the `water` block.

```json
{
  "water": {
    "default_profile": "singapore_tap_carbon_filtered",
    "pub_report_period": "2025-01 to 2025-12",
    "pub_avg": { "total_alkalinity_mg_l_caco3": 35, "total_hardness_mg_l_caco3": 42.7, "calcium_mg_l": 15.5, "magnesium_mg_l": 0.423, "sodium_mg_l": 12.6, "chloride_mg_l": 30, "ph": 8.0, "tds_mg_l": 116, "total_chlorine_mg_l": 2.27, "monochloramine_mg_l": 2.10 },
    "pub_range": { "total_alkalinity_mg_l_caco3": [7, 68], "total_hardness_mg_l_caco3": [7.24, 191], "ph": [7.5, 8.9], "tds_mg_l": [63, 542] },
    "disinfectant": "chloramine",
    "machine_water_rules": { "allow_distilled_or_ro_in_machine": false, "reason": "Rocket warns distilled water may lack conductivity for the electronics (auto-fill)." },
    "user_measured": { "gh_ppm": null, "kh_ppm": null, "measured_on": null },
    "tag": "sourced"
  }
}
```

### S14. Climate and storage (`05` Climate and storage; `04` Freezing)

```markdown
## Warm storage

- Warm storage ages beans faster (Rao). The SCA's staling review cites a Q10 of 1.5 for whole-bean degassing (Labuza 2001), meaning the rate rises about 1.5-fold per 10 °C; ground coffee's Q10 was about twice that. `[sourced: https://www.scottrao.com/blog/restingbeans, https://sca.coffee/sca-news/2012/02/15/what-is-the-shelf-life-of-roasted-coffee-a-literature-review-on-coffee-staling]`
- App: `storage_temp_c` defaults to 30 for a non-air-conditioned Singapore kitchen and 25 for an air-conditioned room. The aging clock runs at `1.5 ^ ((T - 21) / 10)`, which is 1.44 at 30 °C and 1.18 at 25 °C. Don't shorten rest warnings with this factor until the logs support it. `[heuristic]`

## Freezing in humid air

- Freeze after the rest period, not before. Decent froze at 6-7 days and at 12-13 days post-roast and preferred the later point. Vacuum-sealed frozen beans age extremely slowly (Rao). `[sourced: https://www.decentespresso.com/docs/effects_of_using_frozen_beans_on_coffee, https://www.scottrao.com/blog/restingbeans]`
- Use single-dose airtight vials filled close to full. Open a vial only at the grinder and grind straight from frozen. Frozen beans sit far below the dew point of indoor air, so moisture condenses on them within seconds of exposure. Never refreeze beans that have thawed. `[consensus]`
- Frozen beans give much higher flow resistance at the same setting (Decent), so a frozen bag needs a coarser setting than a room-temperature one. If the user always freezes, calibrate the anchor frozen and the modifier becomes zero (E1). `[sourced direction]`
- Effective age stops while beans are frozen (E9). `[heuristic]`
```

### S15. E61 lever and flow-control paddles (`06` Rocket Appartamento TCA, new subsection)

```markdown
## The lever and pre-infusion

- On an E61, mid-lever opens the brew valve and full lever-up switches on the pump. On a plumbed machine, mid-lever gives line-pressure pre-infusion. On a tank-fed vibration-pump machine like the TCA, home-barista posters report mid-lever gives a dribble at most. Clive says true E61 pre-infusion needs a plumbed machine. `[sourced: https://www.home-barista.com/espresso-machines/e61-preinfusion-for-plumbed-and-reservoir-only-models-t35073.html, https://clivecoffee.com/blogs/learn/machine-comparison-pre-infusion]`
- The passive pre-infusion chamber fills automatically in the first seconds at lower pressure. Posters disagree on how much it helps. It is part of the 7-8 s to first drip that the timing convention already includes. `[sourced: home-barista thread above]`
- App: don't offer mid-lever technique as a dial-in variable. Store `preinfusion_mode: "stock"`. `[heuristic]`

## If a flow-control paddle is fitted

- A paddle (needle valve on top of the E61) sets water flow into the group. WLL sells the TCA with an optional flow paddle. `[sourced: https://www.wholelattelove.com/products/rocket-espresso-appartamento-tca-espresso-machine-with-flow-control-copper]`
- WLL's starting profiles for flow-control E61s (ECM and Profitec): light roasts get 5-8 s of slow pre-infusion at 2-3 g/s, then 5-7 g/s for 5-8 s; medium roasts get about 5 s at 5-6 g/s, then about 30% more, tapering at the end. `[sourced: https://www.wholelattelove.com/blogs/articles/flow-control]`
- Without a brew gauge the user can't see pressure, so use a simple app profile: low flow until the first drops, then fully open. `[heuristic]`
- A slow pre-infusion usually lets the user grind finer before the shot chokes, so a paddle is a new anchor with `flow_control: "paddle"` and its own sensitivity fit. `[heuristic]`
- Brew pressure: the TCA has no external OPV and no brew gauge. A portafilter pressure gauge shows static pressure if the user wants to know it; log it once in the machine profile. `[heuristic]`
```

### S16. `data/espresso_rules.json` patches

Add these top-level keys. `feedback_rules` and `tca_mapping` replace the existing keys. Delete the `aged_28` and `aged_42` modifiers.

```json
{
  "anchor_context": {
    "fields": ["roast_class", "process", "altitude_band", "decaf", "species", "bean_state", "effective_age_days", "feed_method", "rpm", "basket_id", "dose_g", "preset", "flush_level", "flow_control", "puck_screen"],
    "formula": "grind_offset_steps = baseline[new.roast_class] - baseline[anchor.roast_class] + sum(modifiers(new)) - sum(modifiers(anchor))",
    "tag": "heuristic"
  },
  "time_window_model": {
    "base_window_s_at_ratio_2": [25, 30],
    "late_flow_g_per_s": 2.0,
    "formula": "window_s = base_window_s_at_ratio_2 + (yield_g - 2 * dose_g) / late_flow_g_per_s",
    "use_actual_yield_for_feedback": true,
    "upper_cap_s": 36,
    "applies_to_mode": "classic",
    "tag": "heuristic"
  },
  "sensitivity_model": {
    "flow_time": "t_flow_s = time_s - first_drip_s (use 7 if first_drip_s is null)",
    "form": "ln(t_flow_s) = a - b * setting_steps",
    "b_prior_per_step": 0.13,
    "fit_scope": ["bag_id", "feed_method", "rpm"],
    "fit_method": "median of pairwise slopes where only grind changed, shrunk toward prior with weight n / (n + 3)",
    "steps_to_target": "round((ln(t_flow_actual) - ln(t_flow_target)) / b)",
    "fast_flow_offset_steps_prior": 6,
    "fast_flow_offset_range_steps": [4, 10],
    "tag": "heuristic"
  },
  "aging_model": {
    "effective_age_days": "sum of days at room temperature since roast (frozen days count 0) multiplied by climate_factor",
    "climate_factor": "1.5 ^ ((storage_temp_c - 21) / 10)",
    "storage_temp_c_default": 30,
    "grind_drift": "0 until effective day 21, then -1 step per 14 effective days, cap -4",
    "dose_drift": "+0.5 g after effective day 42, within basket limits",
    "learned_override": "after 3+ shots of one bag spanning 7+ days, use that bag's fitted slope",
    "rest_warning": "unchanged by climate_factor",
    "tag": "heuristic (Q10 1.5 for whole-bean degassing, Labuza 2001 via SCA review)"
  },
  "overlap_rules": {
    "altitude_grind_multiplier_if_roast_from_label_conf_ge": { "threshold": 0.7, "multiplier": 0.5 },
    "process_temp_and_ratio_multiplier": 0.5,
    "tag": "heuristic, direction from Rao 2024"
  },
  "fines_choke_rule": {
    "when": { "origin_any": ["Ethiopia"], "or_decaf": true, "choked_shots_in_bag_ge": 2 },
    "then": { "dose_g": -1 },
    "tag": "sourced: Rao 2024"
  },
  "tca_mapping": {
    "preset_temps_c_nominal": { "1": 91.0, "2": 93.3, "3": 94.4, "4": 97.8 },
    "nominal_means": "standard flush level; WLL chart values; Kaffeemacher found presets below target",
    "auto_select_presets": [1, 2, 3],
    "preset_4_allowed_when": "very_light and extraction <= -1 at preset 3 hot level and warmup_minutes >= 40; use with cool level",
    "flush_levels": { "hot": { "extra_s": 0 }, "standard": { "extra_s": 3 }, "cool": { "extra_s": 6 } },
    "deg_c_per_extra_s": 0.5,
    "level_from_delta": "extra_s = clamp(3 - (target_c - preset_c) / 0.5, 0, 6), then nearest level",
    "flush_endpoint_after_idle": "until sputtering stops and the stream runs steady",
    "idle_threshold_min": 10,
    "recent_shot_window_min": 5,
    "recent_shot_flush": "about a quarter of the idle flush",
    "after_steaming": "treat as idle",
    "rebound_wait_s": 30,
    "rebound_wait_range_s": [30, 45],
    "temperature_step_order": ["1-cool", "1-standard", "1-hot", "2-cool", "2-standard", "2-hot", "3-cool", "3-standard", "3-hot", "4-cool", "4-standard", "4-hot"],
    "warmup_warning_below_min": 30,
    "tag": "sourced technique (home-barista HX guide, WLL); TCA magnitudes heuristic"
  },
  "feedback_rules": [
    { "id": "choked", "order": 1, "if": { "yield_lt_fraction_of_target": 0.5, "time_s_gt": 45 }, "then": { "grind_steps": 5, "check": ["feed_method", "dose_vs_basket", "headspace"] }, "explain": "Choked: much coarser, then check feeding and dose." },
    { "id": "channeling", "order": 2, "if": { "flags_any": ["sour_and_bitter", "harsh"], "or_any": ["channeling_seen", "spurts", "first_drip_s_lt_5"] }, "then": { "grind_steps": 0, "show": "puck_prep_checklist" }, "explain": "Signs of channeling. Fix prep before touching grind." },
    { "id": "roast_defect", "order": 3, "if": { "flag": "vegetal", "consecutive_shots_ge": 2, "after_extraction_increase": true }, "then": { "grind_steps": 0, "mark": "roast_defect_suspected", "suggest": ["ratio -0.2", "temperature one step cooler"] }, "explain": "Green or vegetal notes didn't fade with more extraction. Likely the roast, not the grind." },
    { "id": "fast_sour", "order": 4, "if": { "time": "below_window", "extraction_le": -1 }, "then": { "grind_steps": "-clamp(abs(steps_to_target), 1, 4)" }, "explain": "Fast and sour: grind finer." },
    { "id": "slow_bitter", "order": 5, "if": { "time": "above_window", "extraction_ge": 1 }, "then": { "grind_steps": "+clamp(abs(steps_to_target), 1, 4)" }, "explain": "Slow and bitter: grind coarser." },
    { "id": "slow_sour", "order": 6, "if": { "time": "above_window", "extraction_le": -1 }, "then": { "check": ["dose_vs_basket", "headspace"], "grind_steps": 2, "next_if_still": "temperature one step hotter" }, "explain": "Slow but sour: likely past the point where flow stays even. Check dose, then go coarser." },
    { "id": "fast_bitter", "order": 7, "if": { "time": "below_window", "extraction_ge": 1, "or_flags_any": ["drying"] }, "then": { "show": "puck_prep_checklist", "next_if_still": ["temperature one step cooler", "ratio -0.2"] }, "explain": "Fast and bitter usually means a channel or a hot shot." },
    { "id": "in_window_sour", "order": 8, "if": { "time": "in_window", "extraction_le": -1 }, "then": { "ratio": 0.25, "next_if_still": ["temperature one step hotter", "grind_steps -1"] }, "explain": "In time but sour: longer ratio, then hotter, then finer." },
    { "id": "in_window_bitter", "order": 9, "if": { "time": "in_window", "extraction_ge": 1 }, "then": { "ratio": -0.25, "next_if_still": ["temperature one step cooler", "grind_steps +1"] }, "explain": "In time but bitter: shorter ratio, then cooler, then coarser." },
    { "id": "weak", "order": 10, "if": { "extraction": 0, "strength_le": -1 }, "then": { "ratio": -0.2 }, "explain": "Balanced but weak: shorter ratio." },
    { "id": "intense", "order": 11, "if": { "extraction": 0, "strength_ge": 1 }, "then": { "ratio": 0.2 }, "explain": "Balanced but intense: longer ratio." },
    { "id": "dialed", "order": 12, "if": { "extraction": 0 }, "then": { "save": "dialed_recipe", "learn_window_centre_from": "time_s" }, "explain": "Dialed in. Saved for this bag, whatever the time." }
  ],
  "guardrails": {
    "min_setting": "chirp_point + 0.3 when chirp_point is known",
    "max_grind_change_steps_per_shot": 4,
    "dose_limits_vs_basket_g": [-1, 1],
    "one_variable_per_suggestion": true,
    "no_learning_after_change_of": ["water_profile", "basket_id", "burrs", "feed_method", "rpm", "flow_control", "puck_screen"],
    "no_sensitivity_update_if_time_s_outside": [12, 60],
    "repeatability_check": "two shots with identical inputs more than 4 s apart: pause learning, show prep checklist",
    "first_shot_of_session_weight": 0.5,
    "milk_or_iced_taste_weight": 0.5,
    "post_maintenance_shots_excluded": 2,
    "timer_source_correction": "if timer_source == first_drip: time_s += first_drip_s or 7",
    "tag": "heuristic"
  },
  "drink_presets": {
    "flat_white": { "ratio_range": [1.6, 2.0], "milk_g": [100, 130], "milk_temp_c": [55, 60] },
    "latte": { "ratio_range": [1.8, 2.2], "milk_g": [180, 240], "milk_temp_c": [55, 62] },
    "cappuccino": { "ratio_range": [1.8, 2.2], "milk_g": [100, 130], "milk_temp_c": [55, 60], "foam": "thicker" },
    "iced_latte": { "ratio_range": [1.5, 2.0], "ice_g": [100, 150], "cold_milk_g": [150, 200] },
    "iced_americano": { "ratio_range": [2.0, 2.5], "ice_g": [100, 150], "cold_water_g": [120, 180] },
    "milk_temp_source": "Barista Hustle: serve 55-60 C, above 70 C scalds",
    "tag": "heuristic except milk temperature"
  }
}
```

### S17. `data/filter_rules.json` patches

Replace these entries in `recipes` (matched by `id`) and add the new ones. Replace `feedback_rules`. Add `papers`.

```json
{
  "recipes": [
    {
      "id": "kasuya_4_6",
      "name": "Tetsu Kasuya, 4:6 method",
      "brewer": "v60_ceramic_02",
      "dose_g": 20, "water_g": 300, "ratio": 15, "grind": "coarse", "temp_c": 92,
      "steps": [
        { "t": "0:00", "action": "pour", "to_g": 50 },
        { "t": "0:45", "action": "pour", "to_g": 120 },
        { "t": "1:30", "action": "pour", "to_g": 180 },
        { "t": "2:10", "action": "pour", "to_g": 240 },
        { "t": "2:40", "action": "pour", "to_g": 300 },
        { "t": "3:30", "action": "remove dripper" }
      ],
      "target_total": "3:30",
      "tuning": {
        "first_40_percent": "smaller first pour = sweeter (50/70 default); larger first pour = brighter (e.g. 70/50)",
        "last_60_percent": "split into equal pours; more pours for stronger, fewer for lighter (secondary sources)"
      },
      "grind_reference": "Comandante C40, about 30 clicks (secondary)",
      "tag": "sourced"
    },
    {
      "id": "kasuya_switch_hybrid",
      "name": "Tetsu Kasuya, Switch hybrid",
      "brewer": "hario_switch",
      "dose_g": 20, "water_g": 280, "ratio": 14, "grind": "medium-fine",
      "steps": [
        { "action": "valve open, pour", "to_g": 60, "temp_c": 93, "note": "bloom" },
        { "action": "valve open, pour", "to_g": 120, "temp_c": 93, "note": "meanwhile cool kettle to 70 C" },
        { "action": "close valve, pour", "to_g": 280, "temp_c": 70 },
        { "action": "wait", "seconds": 10 },
        { "action": "open valve, drain", "note": "drawdown ends about 3:00; close valve at 3:00 if still dripping" }
      ],
      "target_total": "3:05",
      "tag": "sourced"
    },
    {
      "id": "hoffmann_switch",
      "name": "Hoffmann, Hario Switch",
      "brewer": "hario_switch",
      "dose_g": 15, "water_g": 250, "ratio": 16.7, "grind": "medium", "temp_c": 95,
      "steps": [
        { "t": "0:00", "action": "valve closed, pour", "to_g_range": [30, 45], "note": "bloom, swirl" },
        { "t": "after bloom", "action": "pour", "to_g": 250 },
        { "t": "2:00", "action": "stir both directions" },
        { "t": "2:15", "action": "open valve, drain" }
      ],
      "paper": "Sibarist or V60 02",
      "tag": "sourced"
    },
    {
      "id": "rao_v60",
      "name": "Scott Rao, V60",
      "brewer": "v60_plastic_02",
      "dose_g": 20, "water_g": 330, "ratio": 16.5, "temp_c": 97,
      "steps": [
        { "t": "0:00", "action": "pour", "to_g": 60, "note": "make a well first; spin the bloom hard" },
        { "t": "0:40", "action": "pour", "to_g": 200, "note": "then a very gentle spin under 1 s" },
        { "t": "when slurry about 70% drained", "action": "pour", "to_g": 330, "note": "then a gentle spin" }
      ],
      "pour_style": "low, steady, near-vertical stream; constant kettle height",
      "target_total": "4:00-4:30",
      "tag": "sourced"
    },
    {
      "id": "iced_v60_app_default",
      "name": "Iced pour-over (flash brew), app default",
      "brewer": "v60_or_switch_open",
      "dose_g": 25, "hot_water_g": 225, "ice_g": 150, "total_ratio": 15,
      "grind_offset_steps_from_filter_anchor": -5,
      "temp_c": "roast-based filter temperature",
      "steps": [
        { "t": "0:00", "action": "pour", "to_g": 50, "note": "bloom" },
        { "t": "0:40", "action": "pour", "to_g": 140 },
        { "t": "1:10", "action": "pour", "to_g": 225 },
        { "t": "end", "action": "swirl server to melt ice, serve over fresh ice" }
      ],
      "target_total": "2:00-2:45",
      "tag": "heuristic, within sourced ranges (CoffeeGeek, Blue Bottle)"
    },
    {
      "id": "coffeegeek_japanese_iced",
      "name": "CoffeeGeek Japanese iced coffee",
      "dose_g": 35, "hot_water_g": 250, "ice_g": 250, "total_ratio": 14, "temp_c": 96,
      "pour_rate_g_per_s_max": 5,
      "grind": "one step finer than the usual paper-filter grind",
      "tag": "sourced"
    },
    {
      "id": "hoffmann_iced_aeropress",
      "name": "Hoffmann, iced AeroPress",
      "brewer": "aeropress",
      "dose_g": 22, "hot_water_g": 240, "ice_g": 160, "temp_c": 100,
      "grind": "finer than pour-over",
      "steps": [
        { "t": "0:00", "action": "pour all water, insert plunger a few mm" },
        { "t": "4:00", "action": "gentle swirl" },
        { "t": "4:30", "action": "press gently to the bottom; swirl server to melt ice" }
      ],
      "tag": "sourced, secondary transcription"
    },
    {
      "id": "hoffmann_aeropress",
      "name": "Hoffmann, Ultimate AeroPress",
      "brewer": "aeropress",
      "dose_g": 11, "water_g": 200, "temp_c": 99,
      "grind": "finer end of medium",
      "steps": [
        { "t": "0:00", "action": "pour all water, insert plunger about 1 cm" },
        { "t": "2:00", "action": "gentle swirl" },
        { "t": "2:30", "action": "press gently over about 30 s" }
      ],
      "tag": "sourced, secondary transcription"
    },
    {
      "id": "cold_brew",
      "name": "Cold brew concentrate",
      "dose_g_per_l": 83, "ratio": 12,
      "grind": "coarse, 0.8-1.2 mm (064S about 14-16)",
      "steep_hours": [8, 12], "steep_location": "fridge",
      "filter": "paper",
      "tag": "sourced (Sample Coffee); fridge rule heuristic"
    }
  ],
  "papers": {
    "relative_total_time_vs_hario_tabbed": {
      "hario_tabbed": 1.0,
      "cafec_traditional": 1.01,
      "cafec_abaca_brown": 1.01,
      "cafec_t90": 0.97,
      "cafec_abaca_white": 0.93,
      "sibarist_fast": 0.84
    },
    "note": "Averaged from one roaster's test (up to three grinders per paper; Sibarist in two, T-90 and Cafec Traditional in one). Use only as a prior after a paper change, then re-anchor.",
    "paper_change_is_reanchor_event": true,
    "tag": "sourced_single_test"
  },
  "feedback_rules": [
    { "id": "fast_sour", "if": { "drawdown": "fast", "extraction_le": -1 }, "then": { "grind_steps": -5, "if_total_time_short_by_s_gt": 45, "then_grind_steps": -10 } },
    { "id": "slow_bitter", "if": { "drawdown": "slow", "extraction_ge": 1 }, "then": { "grind_steps": 5, "if_total_time_long_by_s_gt": 45, "then_grind_steps": 10 } },
    { "id": "sour_intense", "if": { "extraction_le": -1, "strength_ge": 1 }, "then": { "ratio": 1 }, "explain": "Sourness rises with strength in filter; lengthen the ratio first." },
    { "id": "uneven", "if": { "flags_any": ["sour_and_bitter"] }, "then": { "technique": "lower, gentler pours; swirl after the last pour; check the paper is seated" } },
    { "id": "hollow", "if": { "extraction_le": -1, "drawdown": "normal" }, "then": { "grind_steps": -5, "next_if_still": "temp_c +2" } },
    { "id": "drying", "if": { "flags_any": ["drying"] }, "then": { "grind_steps": 5, "note": "Rao: use the finest grind that doesn't taste astringent" } },
    { "id": "weak_clean", "if": { "extraction": 0, "strength_le": -1 }, "then": { "ratio": -1 } },
    { "id": "heavy_slow", "if": { "strength_ge": 1, "drawdown": "slow" }, "then": { "grind_steps": 5 } },
    { "id": "past_peak", "if": { "flags_any": ["drying"], "previous_change": "finer" }, "then": { "grind_steps": "revert_last" } },
    { "id": "natural_stall", "if": { "process_any": ["natural", "experimental"], "drawdown": "stalled" }, "then": { "grind_steps": 5, "next_if_still": "temp_c -2" } }
  ]
}
```

### S18. `data/schemas.json` additions to ShotLog and BrewLog

Add these properties. All are optional.

```json
{
  "ShotLog_add_properties": {
    "timer_source": { "enum": ["lever_up", "first_drip", "app"] },
    "basket_id": { "type": "string" },
    "basket_rated_g": { "type": ["number", "null"] },
    "headspace_ok": { "type": ["boolean", "null"] },
    "bean_state": { "enum": ["room", "frozen", "thawed"] },
    "storage_temp_c": { "type": ["number", "null"] },
    "open_date": { "type": ["string", "null"], "format": "date" },
    "flush_level": { "enum": ["hot", "standard", "cool"] },
    "wait_after_flush_s": { "type": ["number", "null"] },
    "group_temp_c": { "type": ["number", "null"] },
    "session_shot_index": { "type": "integer", "minimum": 1 },
    "drink_type": { "enum": ["straight", "flat_white", "latte", "cappuccino", "iced_latte", "iced_americano"] },
    "spurts": { "type": ["boolean", "null"] },
    "uneven_side": { "type": ["boolean", "null"] },
    "early_blond_s": { "type": ["number", "null"] },
    "flow_control": { "enum": ["none", "paddle"] },
    "preinfusion_mode": { "enum": ["stock", "paddle_low_flow"] },
    "kg_through_burrs": { "type": ["number", "null"] },
    "water_profile_id": { "type": "string" },
    "tds_pct": { "type": ["number", "null"] },
    "ey_pct": { "type": ["number", "null"], "description": "tds_pct * yield_g / dose_g" },
    "post_maintenance": { "type": "boolean" }
  },
  "BrewLog_add_properties": {
    "brewer": { "type": "string" },
    "filter_paper": { "type": "string" },
    "kettle_temp_c": { "type": "number" },
    "bloom_g": { "type": "number" },
    "bloom_s": { "type": "number" },
    "pour_count": { "type": "integer" },
    "pour_rate_g_per_s": { "type": ["number", "null"] },
    "total_time_s": { "type": "number", "description": "replace the m:ss string with seconds" },
    "ice_g": { "type": ["number", "null"] },
    "bypass_g": { "type": ["number", "null"] },
    "tds_pct": { "type": ["number", "null"] },
    "ey_pct": { "type": ["number", "null"], "description": "tds_pct * beverage_g / dose_g" }
  }
}
```

---

## 6. Sources

Gear
- https://www.wholelattelove.com/blogs/reviews/rocket-espresso-appartamento-tca
- https://kaffeemacher.de/en/blogs/coffee-knowledge/rocket-appartamento-tca
- https://www.seattlecoffeegear.com/pages/product-resources/rocket-espresso-appartamento-tca-espresso-machine-product-guide
- https://www.coffeeness.de/en/rocket-appartamento-tca-review/
- https://www.wholelattelove.com/products/rocket-espresso-appartamento-tca-espresso-machine-with-flow-control-copper
- https://www.seattlecoffeegear.com/products/rocket-double-filter-basket-18g
- https://manualslib.mx/manual/923736/Rocket-Boxer.html?page=52
- https://coffeechronicler.com/timemore-sculptor-review/
- https://completehomebarista.com/comparisons/timemore-sculptor-064s-grind-settings-for-espresso-and-filter/
- https://honestcoffeeguide.com/timemore-sculptor-064s-grind-settings/
- https://eightouncecoffee.ca/blogs/news/everything-you-need-to-know-about-the-timemore-sculptor-grinder-series
- https://beesbuzz.biz/3911
- https://completehomebarista.com/faqs/equipment/grinders/grinder-break-in-period/

Espresso technique and science
- https://www.osti.gov/pages/servlets/purl/1973594 (Cameron et al., Matter 2020)
- https://www.pnnl.gov/publications/systematically-improving-espresso-insights-mathematical-modeling-and-experiment
- https://coffeegeek.com/opinions/history-technology/turbo-shot-espresso-a-detailed-exploration/
- https://www.home-barista.com/hx-love-manage-brew-temperature.html
- https://www.wholelattelove.com/blogs/tech-tips/temperature-stability-on-a-heat-exchange-espresso-machine
- https://www.home-barista.com/espresso-machines/e61-preinfusion-for-plumbed-and-reservoir-only-models-t35073.html
- https://clivecoffee.com/blogs/learn/machine-comparison-pre-infusion
- https://www.wholelattelove.com/blogs/articles/flow-control
- https://www.baristahustle.com/?p=245568 (headspace)
- https://clivecoffee.com/blogs/learn/headspace-espressos-invisible-enemy
- https://www.home-barista.com/naked-extraction-common-problems.html
- https://decentespresso.com/profile_guide
- https://flairespresso.com/blogs/news/espresso-university-dial-in-light-roasted-coffee
- https://www.decentespresso.com/docs/effects_of_using_frozen_beans_on_coffee
- https://www.baristahustle.com/?p=350279 (Gagné, fines and D10)
- https://clivecoffee.com/blogs/learn/how-often-should-you-backflush-your-espresso-machine

Taste and sensory
- https://pages.uoregon.edu/chendon/coffee_literature/old_literature/1979%20Chem.%20Sens.%20Flavour,%20The%20misuse%20of%20%22sour%22%20and%20%22bitter%22.pdf
- https://baristahustle.com/?p=1997 (DIY extraction tasting)
- https://www.baristahustle.com/?p=806
- https://clivecoffee.com/blogs/learn/dialing-in-espresso-by-taste
- https://sca.coffee/sca-news/25/issue-13/towards-a-new-brewing-chart
- https://coffeecenter.ucdavis.edu/news/uc-davis-coffee-center-contributes-research-new-brewing-control-chart
- https://freshcup.com/why-the-new-coffee-brewing-control-chart-is-a-big-deal/
- https://pmc.ncbi.nlm.nih.gov/articles/PMC7536440/ (Batali et al. 2020)
- https://www.scottrao.com/blog/2019/5/16/was-it-the-green-the-roast-the-extraction

Filter, iced, milk
- https://hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-tetsu-kasuya
- https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao
- https://www.hario-usa.com/blogs/recipes-and-more-from-friends/james-hoffmann-uitimate-v60-technique
- https://honestcoffeeguide.com/brew-recipes/tetsu-kasuya-hybrid-method/
- https://perfectdailygrind.com/2026/03/hybrid-coffee-brewers-making-comeback/
- https://vibrantcoffeeroasters.squarespace.com/blog/v60-filters
- https://coffeechronicler.com/hario-v60-vs-kalita-wave/
- https://coffeegeek.com/guides/howtos/japanese-iced-coffee-how-to
- https://bluebottlecoffee.com/ca/eng/brew-guides/hot-over-ice
- https://aeroprecipe.com/recipes/james-hoffmann-aeropress-recipe
- https://aeroprecipe.com/recipes/james-hoffmann-iced-aeropress
- https://samplecoffee.com.au/brewguides/cold-brew-coffee
- https://www.baristahustle.com/?p=2979 (milk temperature)
- https://perfectdailygrind.com/2023/01/how-do-you-roast-coffee-for-milk/

Beans, storage, rest
- https://www.coffeereview.com/darker-roasted-coffees-not-just-old-school-anymore/
- https://www.scottrao.com/blog/restingbeans
- https://www.scottrao.com/blog/2024/2/26/how-to-approach-brewing-different-coffees
- https://clivecoffee.com/blogs/learn/is-your-coffee-too-fresh
- https://sca.coffee/sca-news/2012/02/15/what-is-the-shelf-life-of-roasted-coffee-a-literature-review-on-coffee-staling
- https://www.baristamagazine.com/2022-is-the-year-we-all-freeze-our-beans/
- https://master--emgoto.netlify.app/japanese-coffee-roast-levels/
- https://sprudge.com/the-sprudge-coffee-guide-to-singapore-142538.html

Water
- https://www.pub.gov.sg/-/media/PUB/PDF/SG-Drinking-Water-Quality.pdf
- https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf
- https://brandconnect.gr/wp-content/uploads/2021/01/SCAE-water-chart-report.pdf
- https://sca.coffee/sca-news/25/issue-9/english/water-and-coffee-acidity-how-to-adapt-your-water-for-different-extraction-methods-25-magazine-issue-9
- https://m.phys.org/news/2014-06-science-coffee.html

Seen in search but not readable from this session (cited only as pointers)
- https://www.home-barista.com/espresso-machines/eric-e61-thermometer-flushing-on-rocket-appartamento-temperature-questions-t49508.html
- https://www.home-barista.com/brewing/new-thinner-hario-v2-tabbed-dramatic-change-to-brew-help-t94074.html
- https://www.home-barista.com/grinders/dear-timemore-064s-078s-users-burr-alignment-questions-t101127.html
