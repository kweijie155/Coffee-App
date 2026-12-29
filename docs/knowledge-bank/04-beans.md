# 04. Beans: what changes the recipe

Order of influence for a starting recipe: roast level first, then process, then density (altitude, decaf), then age since roast. Clive Coffee says roast level has the largest effect on solubility. `[sourced]` Rao argues that coffees roasted to a similar degree mostly need only a grind change, so the engine damps altitude and process nudges when the roast level comes from the label (see `07`). `[sourced direction: Rao 2024]`

## Roast level

Roast words aren't standardised. One roaster's medium is another's medium-dark. `[sourced: Seattle Coffee Gear, Beanbox]` The only objective measure is a colour reading on the Agtron scale, where lower numbers are darker. `[sourced]`

Agtron bands used by Coffee Review (whole bean, M-Basic gourmet scale): `[sourced: Coffee Review]`

| Band | Whole-bean Agtron | Appearance and taste |
|---|---|---|
| Light | > 70 | Light brown to cinnamon, no oil, origin character clear |
| Medium-light | 61-70 | Moderately light brown, bright sweet acidity, dry surface |
| Medium | 51-60 | Medium brown, balanced acidity, fuller body, usually dry |
| Medium-dark | 41-50 | Rich brown, oil droplets may appear, fruit turns chocolaty. Second crack usually starts around 47 |
| Dark | 35-40 | Coffee Review also lists Very Dark 25-34 and Extreme-Dark under 25. The app merges these into `dark` |

- Ground coffee reads higher (lighter) than whole beans, and the gap narrows as roasts darken. `[sourced: home-barista.com]`
- Roasters that publish Agtron numbers may use whole or ground readings and different scales. Treat a published number as roaster-relative unless the label says which. `[sourced: home-barista.com]`
- In lab readings of whole beans, Agtron 58, 48 and 38 went with a lightness (CIE L*) of 31, 28 and 23. `[sourced: PMC9311422]` So from medium to dark there are only about 8 steps of lightness. A photo can tell light from dark, but is often one level off. The borders the app uses for a photo of the beans are in `data/bean_glossary.json` under `roast_from_photo`. `[heuristic]`
- Oil: the lightest espresso roasts show no oil for weeks. Darker roasts are oily out of the roaster or oil up within 3-5 days. `[sourced: home-barista.com]`

Recipe effect: darker means coarser, cooler and a shorter ratio. Lighter means finer, hotter and a longer ratio. `[consensus]`

## Processing method

| Process | Character | Espresso adjustment | Filter adjustment | Tag |
|---|---|---|---|---|
| Washed | Clean, acid-forward | Finer, hotter | Finer, hotter | `[sourced: Clive]` |
| Natural (dry) | Fruit-forward, more body | Slightly coarser, 1-2 °C cooler, gentle start; boozy or ashy when over-extracted | Coarser if the bed stalls | `[sourced: Clive]` |
| Honey / pulped natural | Between washed and natural | Halfway | Halfway | `[heuristic]` |
| Anaerobic, co-ferment, carbonic maceration, thermal shock | Intense, often boozy | Shorter ratio, cooler | 88-93 °C, shorter brew | `[sourced: Perfect Daily Grind]` |
| Wet-hulled (giling basah; often labelled semi-washed in Indonesia) | Earthy, low acidity, heavy body | Treat like natural, cooler | Cooler | `[heuristic]` |

Whether naturals flow faster or slower in espresso is disputed, so let the user's logs decide. `[sourced: home-barista.com]` Long rest tames heavy fermented flavours in anaerobic coffees. `[sourced: home-barista.com]`

## Density: altitude, origin, decaf

- Higher-grown beans are denser and extract slower, so grind finer. Lower-grown beans extract faster, so grind coarser. `[sourced: Clive Coffee]`
- Bands for the app: below 1,200 masl low, 1,200-1,800 medium, above 1,800 high. `[heuristic]`
- Kenyan AA and AB are screen-size grades. PB means peaberry, a bean-shape grade. `[sourced convention]`
- Origin defaults for missing altitude are in `data/bean_glossary.json`. `[heuristic]`

### Decaf

Decaf behaves like a porous, low-resistance bean that gives up solubles quickly and goes stale faster. `[sourced: Barista Hustle community, home-barista.com]`

- Espresso: 1-2 °C cooler, 0.5-1.5 g more dose within basket limits, slightly shorter shot. `[sourced: Barista Hustle community]`
- Sources disagree on grind direction. App rule: start at the anchor, one step cooler, and let the first shot decide. `[sourced, conflicting]`
- Some decafs and fines-heavy Ethiopians choke even when ground coarser. Drop the dose by 1 g first. `[sourced: Rao 2024]`
- Filter: noticeably cooler water and less agitation. `[sourced: home-barista.com]`

## Roast defect or extraction?

| Clue | Under-extraction | Underdeveloped roast |
|---|---|---|
| Typical words | Sour, salty, thin, short finish | Grassy, hay, raw peanut, vegetal, papery |
| Fades when extraction rises (finer, hotter, longer ratio) | Yes | No; bitterness or dryness appears while the green notes stay |
| Astringency | Rare | Common, along with channeling and underripe cherry |

Rao's test for astringency: rule out channeling first, then compare against a darker roast of the same coffee; if it's still astringent, suspect underripe cherry. He links vegetal flavours to underdevelopment, some wet-hulled green, and poor water. `[sourced: Rao 2019]` Barista Hustle lists nutty, vegetal, grassy, salty and savoury among under-extraction flavours, so the overlap is real. `[sourced]`

Engine rule: if the `vegetal` flag appears on 2 shots in a row after extraction was raised, stop grind changes, mark `roast_defect_suspected`, and suggest a shorter ratio or one step cooler. `[heuristic; direction sourced: Rao 2024]`

## Variety, peaberry, screen size

Store `variety`, `peaberry` and `screen_size` when printed. No reliable brewing direction for any of them exists independent of roast and density, so they get no prior modifier. After 3 or more dialed bags share a variety, the learning layer may fit a per-variety offset. `[heuristic]`

## Rest after roast

CO2 left over from roasting interferes with extraction, especially in espresso. Lighter roasts need longer rest. `[consensus]`

| Roast | Espresso, minimum | Espresso, typical peak | Filter, minimum | Sources |
|---|---|---|---|---|
| Dark | 1-2 days | 2-7 days; oily dark roasts earlier, as they can taste rancid within days | 1 day | Rao (about a day for dark, oily roasts), Clive (3-7 days to degas) |
| Medium | 5 days | 7-14 days | 4 days | Clive (7-11 day house standard for espresso), Brew Coffee Home |
| Light | 7 days | 10-21 days | 4-7 days | home-barista.com, Brew Coffee Home, Eight Ounce Coffee |
| Ultra-light / Nordic, air roasts | 14 days | 1-4 weeks | 7-10 days | Rao: air roasts (including Loring) need 1-4 weeks, his own light air roasts peak at 1-2 weeks. A 3-4 week figure for one Gesha is that roaster's advice, not a class default |

App behaviour:

- Below the minimum, warn and suggest waiting or brewing filter instead. `[heuristic]`
- Show how fresh a coffee is: resting, ready, at its best, past its peak. The best days are the typical peak in the table (`peak_days` in `espresso_rules.json`); medium-light and medium-dark lie between their neighbours. Only shown, no recipe uses them. `[consensus; heuristic between]`
- If the bag gives its own rest advice, use it. `[heuristic]`
- Say how long the beans last at the pace of the last two weeks, and by which day the next bag must be roasted so that it has its minimum rest when this one is empty (`supply` in `espresso_rules.json`). `[heuristic]`
- Older beans flow faster. The aging model in `07` pre-adjusts grind, counting freezer days as zero and scaling for storage temperature. `[sourced: Clive; heuristic model]`

## Opened bags

A one-way valve lets CO2 out; it doesn't keep oxygen away once the bag is opened. Squeeze the air out and reseal. In tests reported by Clive, degradation became noticeable at 2% oxygen or more, and nitrogen-flushed bags held up for 90 days unopened. Track `open_date`. `[sourced: Clive]`

## Freezing and bean temperature

- Cold beans grind finer and more uniformly at the same setting. Uman, Hendon et al. (Scientific Reports, 2016) tested down to -196 °C. `[sourced]`
- Beans ground straight from the freezer pull a slower shot at the same setting, so owners grind coarser. One HG-1 owner found grinding frozen shifted the setting more than bean aging did. Decent also reports more flow resistance from frozen beans. `[sourced: home-barista.com, Decent]`
- Warm beans flow faster at the same setting. `[sourced: home-barista.com]`
- Freeze after the rest period, not before. Decent froze at 6-7 days and at 12-13 days post-roast and preferred the later point. Vacuum-sealed frozen beans age extremely slowly (Rao). `[sourced]`
- Use single-dose airtight vials filled close to full, open them only at the grinder, grind straight from frozen, and never refreeze thawed beans. Humidity handling is in `05`. `[consensus]`
- If the user always freezes, calibrate the anchor on frozen beans and the frozen modifier becomes zero (anchor context, `07`). `[heuristic]`

## Tasting-note priors

When the label gives no roast level, tasting notes are a proxy. Full mapping in `data/bean_glossary.json`; a note such as "cinnamon" or "honey" must not be read as a roast or process word (see matching rules in `08`). `[heuristic]`

| Notes on bag | Likely roast |
|---|---|
| Jasmine, bergamot, florals, lemon, tea, stone fruit, berries, tropical fruit | Light to medium-light |
| Red apple, caramel, milk chocolate, almond, hazelnut, brown sugar | Medium |
| Dark chocolate, cocoa, molasses, toasted nuts, spice | Medium-dark |
| Smoky, roasty, bittersweet, tobacco, burnt sugar | Dark |
