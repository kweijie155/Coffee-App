# 10. Tasting and feedback

Every feedback step depends on the user labelling tastes correctly, so this is the first thing the app must get right.

## What to ask after each shot or brew

Two sliders and a few flags. Don't show a list of ten tags.

1. Extraction: Very sour (-2), A bit sour (-1), Balanced (0), A bit bitter (+1), Very bitter (+2).
2. Strength: Weak (-2) to Intense (+2).
3. Flags: sour_and_bitter, drying, vegetal, harsh, salty, stale.
4. Optional: sweetness 0-3.

The extraction score drives grind, ratio and temperature. The strength score drives ratio and dose. For espresso, flags trigger the prep checklist or the roast-defect note. For filter, sour_and_bitter and harsh ask for a more even pour, drying and salty change the extraction, and vegetal and stale add a note that no setting fixes them. Schema: `$defs.Taste` in `data/schemas.json`. `[heuristic]`

## Telling the tastes apart (help text in the app)

| Label | When you notice it | What it feels like | Engine reads it as |
|---|---|---|---|
| Sour | Immediately, front of the mouth | Mouth-watering, lemony, short finish | Under-extracted `[sourced: Clive]` |
| Salty, savoury, thin | Early | Brothy, hollow, no sweetness | Under-extracted `[sourced: Barista Hustle]` |
| Bitter | Late, after swallowing | Lingers at the back of the tongue | Over-extracted `[sourced: Clive]` |
| Drying (astringent) | During and after | A texture, not a taste: gums feel dry and chalky, like over-steeped black tea | Check channeling first, then over-extraction, then roast `[sourced: Rao 2019]` |
| Vegetal, grassy, raw peanut | Throughout; barely changes with extraction | Green, hay-like | Possible underdeveloped roast; stop chasing grind after 2 tries `[sourced: Rao 2019]` |

Why this matters: in O'Mahony et al. (1979), 13.3% of responses to citric acid called it "bitter" and 7.7% of responses to quinine called it "sour". Calling acidity bitter pushes the engine coarser when it should go finer. `[sourced]`

## Tasting rules

- Stir the espresso and taste it at about 50-60 °C. `[consensus]`
- For milk drinks, taste a spoonful of the straight shot before adding milk; otherwise the rating counts at 0.5 in learning. `[heuristic]`
- Filter: sourness rises with strength (TDS) and falls with extraction, and sweetness is highest at low TDS and low extraction (UC Davis panel data behind the 2024 SCA brewing chart). A sour, intense filter cup gets a longer ratio before a finer grind. `[sourced: SCA 25 Magazine]`
- If the extraction score flips sign after a 1-2 step grind change with nothing else changed, treat the earlier label as unreliable and prompt exercise A. `[heuristic]`

## Calibration exercises (onboarding, then every 2-3 months)

The words the app shows are in `data/tasting.json`. Exercise B is the one the app scores.

A. Three-shot ladder, 15 minutes `[heuristic, adapted from Barista Hustle]`

1. One coffee, same dose and grind. Stop shots at 1:1.5, 1:2.5 and 1:3.5 (27, 45 and 63 g for 18 g).
2. Add hot water to the first two until all three weigh the same, so strength roughly matches.
3. Taste blind in random order. The short shot is the sour reference; the long one is the bitter and drying reference.

Barista Hustle's full version uses seven shots in 4 g yield steps, diluted to equal strength. `[sourced]`

B. Reference cups, 5 minutes `[heuristic]`

- Sour: about 1 tsp lemon juice in 200 ml water.
- Bitter: tonic water, left to go flat (quinine).
- Drying: black tea steeped 10 minutes.

The user labels them blind and the app stores the score. If sour and bitter get swapped, show the help table on every taste prompt.

C. Strength ladder `[heuristic]`

Split one shot and add 15 g of water to half. This teaches weak vs intense separately from extraction.

## Optional: refractometer

If the user owns a refractometer, log `tds_pct`. EY = TDS × beverage weight / dose. Espresso usually lands around 18-22% EY, but higher isn't automatically wrong (Decent's Blooming profile cites 24-30%; Rao's V60 targets 22-24.5%). Use TDS to separate strength from extraction; never let it override taste. `[sourced: Decent, Rao]`
