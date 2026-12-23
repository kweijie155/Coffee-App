# 03. Pour-over and drip

## Targets

| Variable | Typical | Notes |
|---|---|---|
| Ratio | 1:15-1:17 | Hoffmann uses 60 g/L (1:16.7). SCA Golden Cup uses 55 g/L (about 1:18). Kasuya's 4:6 uses 1:15 `[sourced]` |
| Temperature, light roast | 96-100 °C | Hoffmann: hotter is better, especially for light roasts; freshly boiled for light roasts `[sourced]` |
| Temperature, medium | 92-95 °C | `[consensus]` |
| Temperature, dark | 88-92 °C | `[consensus]` |
| Temperature, anaerobic and other experimental processes | 88-93 °C, shorter brew | More soluble `[sourced: Perfect Daily Grind]` |
| Bloom | 2-3x dose, 30-45 s, swirled so all grounds are wet | Hoffmann: no more than 3x `[sourced]` |
| Pour rate | 4-6 g/s for single cups | Derived from Hoffmann's timings: about 3-5 g/s in the 1-cup recipe, 7-8 g/s in the Ultimate V60 `[sourced, derived]` |
| Total time (V60) | ~3:00 for 15 g, ~3:30 for 30 g | `[sourced: Hoffmann]` |
| Target strength | TDS 1.3-1.4% | Rao `[sourced]` |

Temperatures are kettle setpoints, not slurry temperatures. In a panel study, drip brews at 87, 90 and 93 °C tasted the same once TDS and extraction were matched (Batali et al., 2020), so treat temperature mainly as a way to reach extraction, and change grind first. `[sourced]`

Pour speed and paper shift drawdown time as much as grind does. When dialing in, keep the pour schedule and paper fixed and change only grind. `[sourced: home-barista.com, Vibrant Coffee Roasters]`

## Brewer choice for K

Recommendation: a Hario Switch 02 with V60 02 papers. Open, it brews like a V60; closed, it's immersion, which depends less on pour technique. It runs every V60 and Switch recipe below. Add a plastic V60 02 later for percolation work; Hoffmann and Rao both prefer plastic for heat retention. `[heuristic, reviewer judgment; plastic preference sourced: Rao]`

- Kalita Wave and other flat-bottom brewers give even cups, but the stainless Wave's filter can drag down and block a drain hole. Coffee Chronicler recommends the V60 over the Kalita for beginners. `[sourced: Coffee Chronicler]`
- Origami, Orea and April behave like flat-bottom brewers with their own papers. Treat each brewer and paper pair as its own anchor. `[heuristic]`

## Paper

Pick one paper and keep it. In one roaster's test at a fixed grind, total time was 2:41 with Hario tabbed, 2:43 Cafec Traditional, 2:40 Cafec Abaca brown, 2:36 Cafec T-90, 2:29 Cafec Abaca white and 2:03 Sibarist. `[sourced, single test: Vibrant Coffee Roasters]` A paper change is a re-anchor event. Relative factors are in `data/filter_rules.json` (`papers`).

## Recipes

### 1. Hoffmann, A Better 1 Cup V60 (Nov 2022)

15 g coffee, 250 g soft filtered water, freshly boiled for lighter roasts. Grind a little finer than you think. Preheat well; plastic V60 holds heat best. `[sourced: Hoffmann video description]`

| Time | Action | Total water |
|---|---|---|
| 0:00 | Bloom pour | 50 g |
| 0:10-0:15 | Gentle swirl | |
| 0:45-1:00 | Pour | 100 g |
| 1:10-1:20 | Pour | 150 g |
| 1:30-1:40 | Pour | 200 g |
| 1:50-2:00 | Pour | 250 g |
| 2:00 | Gentle swirl, let it drain | |
| ~3:00 | Done | |

Too fast or acidic: finer. Too slow or bitter: coarser. `[sourced: Hoffmann]`

### 2. Hoffmann, Ultimate V60 (2020)

30 g coffee, 500 g water, medium-fine, as hot as possible.

| Time | Action | Total water |
|---|---|---|
| 0:00 | Bloom with 2x dose, swirl | 60 g |
| 0:45-1:15 | Pour to 60% | 300 g |
| 1:15-1:45 | Pour to 100% | 500 g |
| 1:45 | Gentle stir, then swirl | |
| ~3:30 | Drawdown complete | |

`[sourced: Hario/Hoffmann]`

### 3. Tetsu Kasuya, 4:6 method (2016 World Brewers Cup)

20 g coffee, coarse grind, 300 ml water at 92 °C, ceramic V60 02. `[sourced: Kasuya, Hario UK interview]`

| Time | Pour | Total water |
|---|---|---|
| 0:00 | 50 g | 50 g |
| 0:45 | 70 g | 120 g |
| 1:30 | 60 g | 180 g |
| 2:10 | 60 g | 240 g |
| 2:40 | 60 g | 300 g |
| 3:30 | Remove the dripper | |

- The first 40% (120 g) sets sweetness vs acidity. The 50/70 split is the sweeter variant; a bigger first pour (e.g. 70/50) gives more acidity. `[sourced]`
- The last 60% (180 g) sets strength. More, smaller pours give a stronger cup; fewer give a lighter one. `[sourced, secondary]`
- Grind reference: about 30 clicks on a Comandante C40. `[sourced, secondary]`

The user can change taste without touching the grinder, which suits the app.

### 4. Scott Rao, V60

20 g coffee, 330 ml water at 97 °C, plastic V60, 4:00-4:30 total. `[sourced: Rao, Hario UK interview]`

1. Make a well in the grounds. Pour 60 ml and spin the bloom hard.
2. At 0:40, pour to 200 ml, then give a very gentle spin under 1 s.
3. When the slurry is about 70% drained, pour to 330 ml, then a gentle spin.

Pour low with a steady, near-vertical stream at a constant kettle height. The Rao spin flattens the bed and reduces channeling in the final drawdown; Rao says he didn't invent it, and a cafe test reported by Barista Hustle found it didn't significantly raise extraction. `[sourced]`

Rao's filter rules: use the finest grind that doesn't taste astringent, and start too coarse rather than too fine, because clogged brews are hard to read. `[sourced: Rao 2024]`

### 5. Hario Switch

Hoffmann: 15 g, 250 g, medium grind, 95 °C, Sibarist or V60 02 paper. Valve closed from the start. Bloom with 30-45 g and swirl, pour to 250 g, stir both directions at 2:00, open the valve at 2:15. `[sourced: Perfect Daily Grind]`

- Total time: about 3:15-4:15. The valve opens at 2:15 and the drawdown takes 1-2 minutes: "around 2 minutes" in Square Mile's Switch guide, 1-2 minutes at Seattle Coffee Gear, and 3:30-4:00 in total from an owner on home-barista.com. Others report 30-60 s, so a quick drawdown that tastes balanced is fine. `[sourced, derived]`
- Capacity: Hario rates the size 02 at 200 ml of finished coffee; Coffee Chronicler measures about 250 ml with the valve closed. So 250 g is the most that fits, and a stronger or weaker cup changes the coffee, not the water. `[sourced]`
- If it stalls: close the valve, pour the water first, then add the coffee and stir. `[sourced: Square Mile]` The app keeps that way of brewing for the next brews, and the timer starts as the coffee goes in. `[heuristic]`
- If it's sour or thin and the grind and temperature had their turn: keep the valve closed for another 30 s. `[sourced: Hario UK]` The stir moves along with the valve. The app stops at 3:15, because published Switch recipes open the valve between 1:30 and 3:00 and a full immersion levels off. `[heuristic]`
- Strength follows the coffee and the water much more than the grind in a full immersion, so a weak or strong cup gets more or less coffee first. `[sourced: Liang et al. 2021, measured at equilibrium]`

Kasuya hybrid: 20 g, 280 g (1:14), medium-fine. `[sourced: Honest Coffee Guide]`

1. Valve open: pour 60 g at 93 °C (bloom), then pour to 120 g. Meanwhile cool the kettle to 70 °C.
2. Close the valve, pour to 280 g at 70 °C.
3. Wait 10 s, open the valve. Drawdown ends about 3:00 (about 3:05 total).

### 6. Batch (automatic drip) brewers

- SCA Certified Home Brewers must hit 92-96 °C and finish a full batch in 4-8 minutes; over 8 minutes fails. `[sourced: SCA, Moccamaster]`
- Ratio 55-60 g/L, medium grind. `[sourced: SCA Golden Cup]`
- Certified examples: Moccamaster KBGV Select and Cup-One, Ratio Six, Wilfa Performance Thermo, Bonavita 8-cup. `[sourced: SCA list]`

### 7. AeroPress and iced recipes

Hoffmann's AeroPress and iced AeroPress, Japanese-style iced pour-over and cold brew are in `11-milk-and-iced.md` and `data/filter_rules.json`.

## Bypass

If a brew is clean but too strong, add hot water after brewing instead of changing grind. `[sourced: Kasuya hybrid notes]`

## Troubleshooting rules (filter)

The app's version is `feedback_rules` in `data/filter_rules.json`, where the first rule that fits wins.

Grind changes default to 5 steps (0.5 on the dial) and 10 steps when total time misses by more than 45 s. Smaller changes are below what most people can taste at filter grind sizes. `[heuristic]`

When a change would reach or pass a setting that already tasted the opposite way, go halfway. That holds for the grind, the temperature, the coffee and the steep time. Closer than 2 steps, 1 °C, 0.5 g or 15 s, that setting is as good as it gets, so change the next one. `[heuristic]`

A recipe that has been balanced only changes when two of its last three cups were off the same way. One odd cup means: brew it once more. `[heuristic]`

| Observation | Likely cause | First fix | If that fails |
|---|---|---|---|
| Fast drawdown, sour, thin | Under-extracted | 5 steps finer | 5 more, then 2 °C hotter |
| Slow and sour | Under-extracted, and finer would clog it more | 2 °C hotter | Steep 30 s longer `[sourced: Hario UK]`, then 5 steps finer |
| Slow, bitter or drying | Over-extracted | 5 steps coarser | 5 more, then gentler pours, then 2 °C cooler |
| Stalled | Clogged by fines | 5 steps coarser | Water first, then the coffee `[sourced: Square Mile]` |
| Bitter without a slow drawdown | Over-extracted | 5 steps coarser | 2 °C cooler |
| Sour and intense | Sourness rises with strength in filter (UC Davis data behind the 2024 SCA chart) | Longer ratio (e.g. 1:15 to 1:16) before grinding finer `[sourced: SCA 25 Magazine]` | 5 steps finer |
| Sour and bitter together, or sour with a dry or harsh finish | Uneven bed: dry clumps, channels, fines | Wet the coffee evenly: shake it level, swirl until there are no dry clumps, pour the rest low and slowly | 5 steps coarser, then 2 °C hotter |
| Harsh, not sour or bitter | Uneven bed | Wet it evenly, as above | 5 steps coarser, then 2 °C cooler |
| Salty or savoury, otherwise balanced | Under-extracted `[sourced: Barista Hustle]` | 2 °C hotter | 5 steps finer |
| Hollow, little sweetness, slightly sharp, normal time | Under-extracted | 5 steps finer | 2 °C hotter, then steep 30 s longer |
| Drying (astringent) | Too fine, or past the peak | 5 steps coarser; revert the last finer step if that caused it `[sourced: Rao; r/Coffee advice]` | 2 °C cooler |
| Weak but clean | Ratio too long | Shorter ratio (e.g. 1:16 to 1:15) | 5 steps finer |
| Bitter and weak | Over-extracted from too little coffee | More coffee | 5 steps coarser |
| Strong but clean | Ratio too short | Longer ratio (e.g. 1:16 to 1:17); for this cup, add hot water | |
| Heavy and slow | Too strong | Less coffee | 5 steps coarser |
| Natural or anaerobic coffee stalls | Fines, high solubility | 5 steps coarser | Water first, then 2 °C cooler |
| Grassy, or flat and papery | The roast, or old beans | No setting fixes it; the app says so and goes by the rest of the taste | |
