# 08. Photo parsing

The bag label carries most of the useful signal. A photo of the beans adds a rough roast estimate at best. Design for label first, beans as fallback.

## Capture modes

| Mode | What the user shoots | What the app extracts | Expected reliability |
|---|---|---|---|
| Bag front + back | Label text, roast-date sticker, roaster's brew guide | All BeanProfile fields | High for printed fields, medium for stylised fonts |
| Beans | A layer of beans on white paper in daylight, no flash | Roast band, oil sheen, evenness | Low to medium |
| Roaster website or receipt (optional) | Screenshot | Process, altitude, variety | High |

Ask for two shots of the bag (front and back), since roast dates and altitude are often on the back or a sticker.

Image handling for the Claude API: JPEG, PNG, GIF and WebP are accepted, up to 8000×8000 px and 10 MB each. Large images are downscaled (long edge 1,568 px on standard models, 2,576 px on high-resolution models), and heavy compression or downscaling can make small text unreadable. Resize to about 1,500-2,000 px on the long edge, crop to the label, and keep JPEG quality high. An iPhone's own format (HEIC) isn't accepted, so the app draws every photo on a canvas first and sends a JPEG of at most 2,000 px. Claude may misread low-quality, rotated or very small images, so always show a confirm screen. `[sourced: Claude vision docs]`

## How the app reads a photo

There are two readers, one after the other. Both give plain text, which goes into the box **Text on the bag**, and one parser (`src/parser/label.ts`) makes fields of it. So a photo, pasted text and an answer from Claude all follow the matching rules below, and the user can correct what was read and read it again.

| Reader | When | Costs | Measured on 8 made-up bags |
|---|---|---|---|
| A small model on the phone: PaddleOCR v6 tiny (`src/reader/`) | Always first | Nothing. 10 MB the first time, offline after that. The photo stays on the phone | 53 of 55 facts right and none wrong, on good photos and also on tilted, dim and blurry ones |
| Claude: one tap with the helper (`helper/`), or by hand in the Claude app | When the user asks, for a label the phone gets wrong | A few US cents with the helper. By hand it is part of the user's own Claude plan | Not measured |

- The model on the phone knows Latin letters and Chinese characters. It has no letters for Thai or for Japanese kana, and only a few of the Vietnamese ones. For those labels, ask Claude.
- `src/reader/lines.ts` puts the pieces of text in the order a person reads them: a table row by row, two columns one after the other. The biggest letters that can be a name are taken as the coffee's name, marked `(?)`.
- A photo that lies on its side or upside down is turned and read again. When the letters are small, the part with the text is read once more at a larger size.
- The app keeps the first photo with the coffee, at 1,000 px (`src/reader/photo.ts`), and takes the colour of the bag from it (`src/reader/colour.ts`). Both are for the eye only. No recipe uses them.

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
| `roaster_recipe` | "18 g in, 40 g out, 28 s, 94 °C" | Strong prior; beats the generic table (`07`, "Recipes from elsewhere") |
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
- A roast level that is the only word on its line, or stands only beside the weight ("250 g - light"), counts at `paste_confidence.alone`. Not after a line that asks about something else, such as "Acidity" or "Body" (`roast_alone`). `[heuristic]`
- When no roast date is labelled, a single full date that can be one counts at `alone` too. Two such dates, or one beside "best before", count for nothing (`date_alone_note`). `[heuristic]`
- `(?)` behind a line means that the photo reader or Claude wasn't sure of it. It counts at `paste_confidence.unsure`, unless another line says the same. `[heuristic]`
- "Not printed", "unknown", "n/a" and a place left open in a form ("Roaster: <as printed>") are no value (`no_value`). The marks a chat puts around text (bold, links, tables) are taken away first.
- **Names.** A label comes first ("Roasted by", "Farm", "产地"). Without one, a line with "Roasters", "Coffee Co" and the like is the roaster (`names`), when its other words can be a name. A region is known from its label, or from a short list of well-known ones (`origin_regions`), which also name the country when none is printed.
- **Recipes** in the text are read by `src/parser/recipe.ts` before anything else, because "Coffee: 15 g" is no name and 250 g of water is no bag. What counts as a dose, a ratio or a time is in `conversion.json` (`plausible`). `07` says what happens with them.

A field at or below `paste_confidence.check_at_or_below` is marked **Check this** in the form.

## Dates

- Default day-month order for Singapore, Malaysia, Indonesia, Thailand and Vietnam labels. Japan, China, Taiwan and Korea use year-month-day. US and Philippine labels often use month-day. If both numbers are 12 or less and the order is uncertain, ask. `[heuristic]`
- Thai labels may use the Buddhist Era: subtract 543 (2569 = 2026). Taiwanese labels may use the Minguo year: add 1911 (115 = 2026). `[consensus]`
- Reject a roast date in the future or more than 365 days old, and ask. `[heuristic]`

## Roast words in other languages

- Japanese roasters often use an 8-level katakana scale but map it to 浅煎り / 中煎り / 深煎り differently: at one roaster ミディアム (Medium) is 浅煎り (light); at another シティ (City) counts as 深煎り. Read katakana names at confidence 0.4 and prefer kanji terms when both are printed. 中浅煎り (light-medium) and 極深煎り (very dark) are included. `[sourced: emgoto Japanese roast levels]`
- Chinese, Vietnamese, Thai and Bahasa terms are in the glossary at heuristic confidence.

## What Claude is asked

`src/app/questions.ts` writes two questions. The one to read the photos of a bag goes through the helper, or is copied for the Claude app. The one for recipes is only copied, for any chat app that can search the web. They hold what is on the bag and the gear, and nothing else about the user, who can read them first.

Claude answers in plain lines, not in JSON. The user can read and correct them, an answer that was copied only half still works, and the same parser reads a bag, a website and Claude. The answer to a photo:

```
Roaster: Paper Boat Roasters
Coffee: Kochere
Country: Ethiopia
Region: Yirgacheffe
Process: Washed
Roast: Light (?)
Altitude: 1950-2200 m
Roast date: 2026-12-12
Weight: 250 g
Tasting notes: Jasmine, bergamot, peach
```

A recipe, printed on the bag or found:

```
Recipe: Filter
By: Paper Boat Roasters
Link: https://example.com/brew-guide
For: this coffee
Why: Their own recipe for this coffee.
Brewer: V60
Coffee: 15 g
Water: 250 g
Temperature: 94 C
Grinder: Comandante C40
Grind: 24 clicks
Time: 2:45-3:15
0:00 Pour to 45 g and swirl
0:45 Pour to 150 g
1:20 Pour to 250 g
```

Rules in the question about a photo:

- Only what the bag says. A line without a value is left out, never guessed, and `(?)` marks a value that is hard to read.
- A date whose day and month could be either way round is written as printed, so the app can ask.
- Country, process, roast level and tasting notes in English, whatever the label's language.

Rules in the question about recipes:

- The roaster's own recipe for this coffee first, then the roaster's usual one, then one for a similar coffee, then a well-known one for this way of brewing. At most 3.
- Their own numbers and their own grinder setting. The app does the converting.
- Only pages that were really opened, and nothing from memory. The app can't check that, so the card of the recipe has the link.

## Estimating roast from a bean photo

- Image classifiers for roast level work in controlled conditions. A 2025 Journal of Food Science study compared CNN (Xception), SVM, random forest and AdaBoost models; a King Mongkut's University team built "Coffee Roast Intelligence", a MobileNet Android app for green, light, medium and dark. `[sourced]`
- Colour in consumer photos shifts with room lighting, angle, and whole vs ground. `[sourced: Beanbox]`

App rules `[heuristic]`:

1. Beans on plain white paper in daylight, no flash. White-balance on the paper before estimating colour.
2. Output 4 bands (light, medium, medium-dark, dark) with confidence ≤ 0.5.
3. Visible oil points to medium-dark or darker. A dry matte surface points to medium or lighter, unless the bag is weeks old and dark. `[sourced: Coffee Review, home-barista.com]`
4. Mixed colours suggest a blend or uneven roast; widen the recommendation ranges.
5. Label beats photo unless label confidence is below 0.4.

### How the app does it

`src/reader/beans.ts` measures a small copy of the photo (240 px):

- **The paper** is what is bright, of one colour and in large pieces. It stands for white. So a yellow lamp, a dim room or a phone that made the photo brighter change nothing, and a side of the sheet that is further from the window is allowed for.
- **The beans** are what is much darker than the paper, rough and brown. The counter around the paper is left out, because it reaches the edge of the photo.
- Their lightness is a CIE L* where the paper is 100: the average of the middle half of their pixels, without the gaps, the shine and the edges.
- The level comes from `roast_from_photo` in `data/bean_glossary.json`.
- Without paper, without roasted beans or in the dark it says what to do differently, and guesses nothing. Green beans, a bag and a cup of coffee aren't roasted beans.

It was tried on drawn piles of a known colour, and on 287 photos from Open Images (CC BY 2.0). Six of those show roasted beans on something white. It found the paper and the beans in all six, and in five a level that fits how they look (the sixth has green and roasted beans side by side). Nobody wrote down how dark those beans really were, so the borders between the levels are untested. `[heuristic]`

The number is worth more next to other photos by the same phone on the same paper: "darker than your Kochere" holds even when the borders are a little off. That is why the app shows all photographed beans in one row, from light to dark, and marks the ones whose level is printed on the bag.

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

Before recommending, show the parsed fields with low-confidence ones highlighted, and let the user correct them in one tap. In the app this is the bag form itself: it fills in, marks what to check, never overwrites what was typed, and saves nothing until **Save bag**. Save corrections as training data for the parser and for roaster-level priors.
