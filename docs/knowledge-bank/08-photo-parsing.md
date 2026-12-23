# 08. Photo parsing

The bag label carries most of the useful signal. A photo of the beans adds a rough roast estimate at best. Design for label first, beans as fallback.

## Capture modes

| Mode | What the user shoots | What the app extracts | Expected reliability |
|---|---|---|---|
| Bag front + back | Label text, roast-date sticker, roaster's brew guide | All BeanProfile fields | High for printed fields, medium for stylised fonts |
| Beans | A layer of beans on white paper in daylight, no flash | Roast band, oil sheen, evenness | Low to medium |
| Roaster website or receipt (optional) | Screenshot | Process, altitude, variety | High |

Ask for two shots of the bag (front and back), since roast dates and altitude are often on the back or a sticker.

Image handling for the Claude API: JPEG, PNG, GIF and WebP are accepted, up to 8000×8000 px and 10 MB each. Large images are downscaled (long edge 1,568 px on standard models, 2,576 px on high-resolution models), and heavy compression or downscaling can make small text unreadable. Resize to about 1,500-2,000 px on the long edge, crop to the label, and keep JPEG quality high. Claude may misread low-quality, rotated or very small images, so always show a confirm screen. `[sourced: Claude vision docs]`

## Fields to extract

| Field | Typical label forms | Notes |
|---|---|---|
| `roaster` | Logo, brand name | Per-roaster priors help later |
| `coffee_name` | "Kochere", "House Espresso" | |
| `origin_country`, `region`, `producer_or_farm` | "Ethiopia, Yirgacheffe, Kochere" | Blends list several origins |
| `variety` | Heirloom, 74110, Gesha/Geisha, SL28, Bourbon, Caturra, Typica, Pacamara | Known names and other spellings are in `bean_glossary.json` under `varieties`. Heirloom is a trade word for mixed local Ethiopian types, so it is a variety, not a species |
| `process` | Washed, natural, honey, anaerobic, carbonic maceration, thermal shock, co-ferment, wet-hulled | Normalise with the glossary |
| `altitude_masl` | "1,950-2,200 masl", "2000m", "6,500 ft" | Feet × 0.3048. Store min and max |
| `roast_level_text` | "Light", "Filter roast", "Omni", "City+", "浅煎り" | Normalise via glossary, inside a labelled field only |
| `agtron` | "Agtron 72", "#72", "72/90" | Two numbers usually mean whole/ground |
| `intended_use` | Filter, espresso, omni | |
| `tasting_notes` | "Jasmine, bergamot, peach" | Roast priors only; never roast or process words |
| `roast_date` | "Roasted on", "R:", "焙煎日", "烘焙日期", "tanggal sangrai", "ngày rang", "วันที่คั่ว" | Never infer from best-before |
| `best_before` | "Best before", "BB" | Store, don't convert |
| `decaf` | "Decaf", "Swiss Water", "EA / sugarcane", "Mountain Water", "CO2 process" | Only with "decaf" nearby |
| `species` | Arabica, robusta, liberica, excelsa | Common in Southeast Asian blends |
| `blend_components` | Percentages if printed | |
| `roaster_recipe` | "18 g in, 40 g out, 28 s, 94 °C" | Strong prior; beats the generic table |
| `net_weight_g` | 200 g, 250 g, 1 kg | Counts remaining doses |

## Matching rules (avoid false hits)

Naive substring matching misfires on almost every bag. `[heuristic, from expert review]`

| Phrase on the bag | False match it would cause |
|---|---|
| "Store in a cool, dark place" | roast `dark` |
| "Away from light", "keep away from heat, light and moisture", "light body" | roast `light` |
| "Light \| Medium \| Dark" printed as a scale, "medium to dark" | roast `light` or `dark` |
| "Roasted on a 1.5 kg roaster", "roasted 24/7" | a roast date |
| An empty "Roast date:" above "Best before 01/08/2027" | the best-before date as the roast date |
| Variety "Java" | origin Indonesia |
| "French press", "Italian espresso" | roast `french`, `italian` |
| "Ho Chi Minh City" | roast `city` |
| Tasting note "cinnamon" or "honey" | roast `very_light`, honey process |
| "Natural sweetness" | natural process |
| "Cold brew", "brew guide" | filter intent |
| "One-way CO2 valve", "pear", "tea" | decaf (via `co2` or `ea`) |

Rules (in `data/bean_glossary.json`, `matching_rules`):

- Whole-word matches only.
- Roast and process words count only inside a labelled field ("Roast:", "Process:") or within about 25 characters of a context word (roast, 焙煎, 烘焙, คั่ว, sangrai, rang).
- Apply the stoplist phrases before matching.
- `ea`, `co2` and `sugarcane` mean decaf only when "decaf" or "decaffeinated" is nearby.
- "Cinnamon" is a roast word only when followed by "roast".
- Storage advice (`not_roast_after`: "away from", "store in"...) never names a roast level, up to the end of the sentence.
- "Roasted on" and "roast date" are about the date, so they are not context for a roast level nearby.
- When a scale or a range names two or more roast levels, leave the field empty and ask.
- A labelled process beats one printed elsewhere, and an experimental step beats washed, natural or honey. When two others disagree, leave the field empty and ask. When a labelled process is not experimental but an experimental word is printed elsewhere, fill it in and warn.
- "Sun dried" (`drying_not_process`) means natural only when the label names no other process. `[heuristic]`

## Dates

- Default day-month order for Singapore, Malaysia, Indonesia, Thailand and Vietnam labels. Japan, China, Taiwan and Korea use year-month-day. US and Philippine labels often use month-day. If both numbers are 12 or less and the order is uncertain, ask. `[heuristic]`
- Thai labels may use the Buddhist Era: subtract 543 (2569 = 2026). Taiwanese labels may use the Minguo year: add 1911 (115 = 2026). `[consensus]`
- Reject a roast date in the future or more than 365 days old, and ask. `[heuristic]`

## Roast words in other languages

- Japanese roasters often use an 8-level katakana scale but map it to 浅煎り / 中煎り / 深煎り differently: at one roaster ミディアム (Medium) is 浅煎り (light); at another シティ (City) counts as 深煎り. Read katakana names at confidence 0.4 and prefer kanji terms when both are printed. 中浅煎り (light-medium) and 極深煎り (very dark) are included. `[sourced: emgoto Japanese roast levels]`
- Chinese, Vietnamese, Thai and Bahasa terms are in the glossary at heuristic confidence.

## Vision prompt template

Send both bag images with this instruction and ask for JSON that validates against `BeanProfile` in `data/schemas.json` (use the API's structured outputs where available). Put the images before the text.

```
You are reading a specialty coffee bag. Extract only what is printed or clearly visible.
Return JSON matching the BeanProfile schema. For every field include:
  value, confidence (0-1), evidence (the exact text or visual cue you used).
Rules:
- If a field is not visible, set value to null and confidence to 0. Do not guess.
- Do not infer roast_date from best_before. Report dates exactly as printed, plus your
  reading as YYYY-MM-DD and the date order you assumed.
- Convert altitude in feet to metres. Keep ranges as min/max.
- Read roast and process words only from a labelled field or next to a roast/process word.
  Ignore storage advice ("cool, dark place"), brew-method names and tasting notes.
- Normalise process and roast words using the provided glossary; keep the original text in evidence.
- Translate non-English labels (Bahasa Indonesia, Vietnamese, Thai, Japanese, Chinese are common).
- If the roaster prints a brew recipe, capture it in roaster_recipe.
- If beans are visible, describe colour, surface oil and evenness, with confidence no higher than 0.5.
```

Pass the glossary and stoplist from `data/bean_glossary.json` in the prompt.

## Estimating roast from a bean photo

- Image classifiers for roast level work in controlled conditions. A 2025 Journal of Food Science study compared CNN (Xception), SVM, random forest and AdaBoost models; a King Mongkut's University team built "Coffee Roast Intelligence", a MobileNet Android app for green, light, medium and dark. `[sourced]`
- Colour in consumer photos shifts with room lighting, angle, and whole vs ground. `[sourced: Beanbox]`

App rules `[heuristic]`:

1. Beans on plain white paper in daylight, no flash. White-balance on the paper before estimating colour.
2. Output 4 bands (light, medium, medium-dark, dark) with confidence ≤ 0.5.
3. Visible oil points to medium-dark or darker. A dry matte surface points to medium or lighter, unless the bag is weeks old and dark. `[sourced: Coffee Review, home-barista.com]`
4. Mixed colours suggest a blend or uneven roast; widen the recommendation ranges.
5. Label beats photo unless label confidence is below 0.4.

## Edge cases

| Case | Handling |
|---|---|
| Blend with no roast level | Medium for espresso blends, medium-light for filter blends; confidence 0.4 |
| Two roast dates (sticker and print) | Take the sticker; flag |
| No roast date | Ask when they bought it; rest checks "unknown" |
| Nanyang-style kopi beans roasted with sugar or margarine | Flag: the coating may gum the burrs, and these coffees don't fit this dial-in model `[heuristic]` |
| Pre-ground coffee | No grind setting; ratio and method only |
| Capsule or instant | Out of scope |
| Unsupported script | Return what was read; ask the user to confirm process and roast |

## Singapore roasters

Build per-roaster priors (roast-level calibration, rest advice, recipe) from the user's corrections instead of hardcoding a list. Two dated data points: Apartment Coffee focuses on light roasts served as filter, and Liberty Coffee roasts on a Loring (air roasts may need 1-4 weeks of rest, per Rao). `[sourced, 2020 guide]`

## Confirm screen

Before recommending, show the parsed fields with low-confidence ones highlighted, and let the user correct them in one tap. Save corrections as training data for the parser and for roaster-level priors.
