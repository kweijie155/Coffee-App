# 11. Milk and iced drinks

Both are likely daily drinks in Singapore. Each drink is stored as `drink_type` on the shot, and tastes judged through milk or ice count at 0.5 in learning. `[heuristic]`

## Espresso for milk

- Medium and darker roasts usually suit milk. Light-roast acidity often reads as sour in milk and delicate florals get lost; lighter roasts tend to pair better with oat milk than dairy. `[sourced: Perfect Daily Grind]`
- Dial in the shot as usual, then shorten the ratio for milk: 1:1.6-2.0 gives more intensity per gram of milk. Light roasts in milk: keep 1:2.0-2.3, use the hot flush level, and warn that florals may not survive. Dark and medium-dark roasts: never longer than the roast's own ratio range (1:1.8 for dark), so milk or ice shortens the shot and never lengthens it. `[heuristic]`

| Drink | Shot (18 g) | Milk | Milk temp | Tag |
|---|---|---|---|---|
| Flat white | 1:1.6-2.0 (29-36 g) | 100-130 g, thin foam | 55-60 °C | `[heuristic]` |
| Latte | 1:1.8-2.2 | 180-240 g, thin foam | 55-62 °C | `[heuristic]` |
| Cappuccino | 1:1.8-2.2 | 100-130 g, thicker foam | 55-60 °C | `[heuristic]` |

## Steaming on the TCA

- Serve milk at 55-60 °C; above 70 °C scalds it. A probe thermometer lags, so milk ends 2-3 °C hotter than the reading when you shut the valve. `[sourced: Barista Hustle]`
- WLL heated 5 oz (about 150 ml) of fridge-cold milk to 60 °C in 19 s at the second-lowest setting, and found the lowest setting still rolled the milk well. If a dark roast calls for preset 1, warn that steaming will be slower. `[sourced: WLL]`
- Technique: purge the wand before and after. Cold milk in a cold pitcher, filled to just below the spout. Stretch with the tip at the surface for 3-5 s for flat whites and lattes (longer for cappuccino), then sink the tip to spin the milk to temperature. Wipe and purge. `[consensus]`
- Pull the shot first and steam second. If steaming comes first, the next shot gets the full flush to a steady stream (`06`). After several milk drinks on a hot preset, flush longer. `[consensus; WLL]`

## Iced filter (Japanese style, brewed hot onto ice)

- Brew hot coffee straight onto ice in the server. Ice is 35-50% of the total water, the total ratio about 1:14-1:16.7, and the grind finer than the hot recipe because less hot water passes through the bed.
- CoffeeGeek: 35 g coffee, 250 ml water at 96 °C, 250 g ice (1:14 total, 1:7 to the hot water), pour slower than 5 g/s, one step finer than the usual paper-filter grind. `[sourced: CoffeeGeek]`
- Blue Bottle's hot-over-ice guide uses a heavier dose with about 75 g of ice and a 1:45-2:15 brew. `[sourced: Blue Bottle]`
- App default: 25 g coffee, 225 g hot water at the roast's filter temperature, 150 g ice (40% ice, 1:15 total). Filter anchor -5 steps; target total 2:00-2:45. `[heuristic, within the sourced ranges]`

## AeroPress (if K buys one)

- Hoffmann, Ultimate AeroPress: 11 g, 200 g water just off the boil, finer end of medium. Pour all the water, insert the plunger about 1 cm, wait 2:00, swirl gently, wait 30 s, press gently over about 30 s. `[sourced, secondary transcription]`
- Hoffmann, iced AeroPress: 22 g, finer than pour-over, 160 g ice in the server, 240 g water just off the boil. Insert the plunger a few mm, steep 4:00, swirl, wait 30 s, press gently, swirl to melt the ice, serve over fresh ice. `[sourced, secondary transcription]`

## Cold brew

1:12 by weight (83 g per litre), coarse grind (0.8-1.2 mm; about 14-16 on the 064S by the chart range), 8-12 h in the fridge, filtered through paper. The ratio already allows for ice. `[sourced: Sample Coffee]` In Singapore, steep in the fridge, not on the counter. `[heuristic]`

## Iced espresso drinks

| Drink | Build | Tag |
|---|---|---|
| Iced latte | 18 g in, 27-36 g out, pulled onto 100-150 g ice, then 150-200 g cold milk | `[heuristic]` |
| Iced americano | Double shot onto 100-150 g ice plus 120-180 g cold water | `[heuristic]` |

Ice dilutes and mutes the drink, so shorter ratios and medium or darker roasts hold up better. Judge extraction from the hot shot or brew before it meets ice. `[heuristic]`

Recipes and presets are in `data/filter_rules.json` (iced and cold brew) and `data/espresso_rules.json` (`drink_presets`).
