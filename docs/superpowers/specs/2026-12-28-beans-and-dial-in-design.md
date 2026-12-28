# A collection of beans and a Dial in tab: design

Part 3. Follows [bean pictures and motion](2026-12-23-bean-pictures-and-motion-design.md) (part 1) and [photo and recipes](2026-12-23-photo-and-recipes-design.md) (part 2).

## What K asked

> I like how the beans are showed visual. Able to upload a photo of beans like the app? I like the tab on collection of beans. The App I'm making should have a collection of beans, and linked shots/ pulls as well as a tab for dial in. Also learn about the other functions, and make them better in my app. Make visuals look better.

The app K means is Tazzina. Its web pages can't be opened from here, so this design goes by K's screenshot and by what a web search shows of its case study, its App Store page and its FAQ. Nothing of its artwork or layout is copied.

## What is wrong today

- **Bags is a plain white list.** Every coffee is a row of grey text with a 44 px picture. That is the opposite of what K liked.
- **It lists bags, not coffees.** Buy the same coffee twice and it is there twice, each with half of the shots.
- **The photo of the bag is thrown away** once it has been read.
- **A shot is a row in a list.** What K tried and which way it is going is spread over three screens.
- **"Today" doesn't say what it is for.** It is where K dials in.

## Tabs

| Tab | Was | What it is |
|---|---|---|
| Dial in | Today | The recipe for the coffee in use, what to change next, and a map of the shots so far. The app still opens here |
| Beans | Bags | The collection: one card per coffee, and a shelf for the ones that are finished |
| History | History | Every shot and brew by day |
| Settings | Settings | Unchanged |

Rejected: five tabs, with both Today and Dial in. Both would show the same next change and the same recipe, and K would have to guess where to pull a shot.

The addresses stay (`/`, `/bags`), so nothing K saved or opened before breaks.

## The card of a coffee

Three versions were drawn with the app's own styles and made-up bags:

| | Idea | Verdict |
|---|---|---|
| **A** | **The card is the bag:** teeth and a seal at the top, folded sides, and a window with K's photo in it | **Chosen.** It is the app's own idea, grown out of the bag picture K asked for, and four of them read as a shelf in a shop |
| B | A flat card with a tilted print | Too close to Tazzina |
| C | The photo as a cover across the card | Half of the screen per coffee, and most bag photos are half kitchen counter |

On the card, from top to bottom: name, roaster, how fresh it is, the window, then one line for espresso and one for filter with the grind, the amounts and how it tasted. A coffee that is dialed in has a round sticker on its window.

- Tap the card: the coffee's own page.
- Tap a line: the Dial in tab, with this coffee and this way of brewing.
- A coffee nobody has brewed yet has one line: "Espresso, not tried yet".

### Its colour

The card takes the colour of K's bag. When a photo is kept, the app works out once which colour covers most of the bag, leaving out what is also at the edges of the photo (the counter), and saves hue, strength and whether the bag is dark. CSS turns that into the card, its text and its lines, at fixed lightness, so the text can always be read (4.5:1 or better) in light and dark mode.

A white or grey bag has no colour to take. Then, and without a photo, the card has the colour of the coffee's process, as in part 1: washed blue, natural coral, honey amber, experimental violet, wet-hulled green.

Without a photo, the window shows the label scene of part 1 instead, larger.

### Its photo

- One photo per coffee. The photo K takes to fill in the form is kept without another question.
- From the coffee's page: add one (camera or library), change it or remove it.
- Drawn again at 1000 px on its long side, as JPEG. That is about 100 kB, and it drops the place and time hidden in the original.
- It stays on the phone, in a store of its own, so opening the app doesn't load all photos at once. It is in the backup file.

## The Beans tab

1. Title, a search button and an add button.
2. **Open:** a card for each coffee with an open bag, last used first.
3. **In the freezer:** the same cards, with frost on the window.
4. **The shelf:** finished coffees as small bags, three in a row, each row on a board. The heart shows which ones to buy again.

One card stands for a coffee. The bag behind it is the open one, else the frozen one, else the last one.

**Collections that fill themselves.** Tazzina has folders you fill by hand. Here the search button opens a panel with a search field, an order (last used, freshest, name) and chips made from what is there: Buy again, Dialed in, Espresso, Filter, a process, a country, a flavour. A chip appears only when it would leave some coffees out and some in. The chosen chip stays in view under the title with a cross to remove it.

**Would you buy it again?** Finishing a bag asks it, with Yes, No and Not sure. Yes gives the heart, which can also be tapped on the coffee's page at any time. Buying a coffee K said No to shows that in the form.

## The page of a coffee

1. The top is the inside of its card: large photo, name, roaster, flavours, on the coffee's colour. Buttons for the heart and the photo.
2. "Dial in" for espresso and filter.
3. **How fresh it is:** a curve with resting, ready, at its best and after, and a bean on the day it is now.
4. **What worked:** the best espresso and the best filter as tickets with their numbers and "Use this again".
5. **Shots and brews**, linked: the map (below) and the list.
6. Its bags, its recipes, the facts from the label.

### Use this again

Tazzina lets you go back in the history to the brew that worked. Here one tap puts that shot's dose, yield, grind, preset and flush on the Dial in tab, marked as "Your shot of 12 Dec", with a way back to the app's own suggestion. It holds until the next shot of the bag, like a grind K sets on the ring. The next suggestion then starts from what K really used. That is how the engine works already.

A frozen or older bag needs another grind than the shot did. The app says so, and doesn't change the number K asked for.

## How fresh it is

The knowledge bank has the shortest rest per roast as data, and the best days only in words (chapter 04). Added to `espresso_rules.json`:

| Roast | Best days for espresso | From |
|---|---|---|
| Very light | 14-28 | chapter 04: 1-4 weeks, from the shortest rest on |
| Light | 10-21 | chapter 04 |
| Medium light | 8-17 | between light and medium, heuristic |
| Medium | 7-14 | chapter 04 |
| Medium dark | 4-10 | between medium and dark, heuristic |
| Dark | 2-7 | chapter 04 |

Days in the freezer don't count, as for the shortest rest. No recipe changes because of this: it is a picture and a sentence. The recipe already has its own rule for older beans.

Words: "Resting, ready in 3 days", "Ready, at its best in 2 days", "At its best for 5 more days", "Past its peak". Below the curve, for a coffee past its peak: "Still good to drink. It flows faster as it ages, so expect to grind a little finer."

## The Dial in tab

1. **The coffee**, on its own colour: photo, name, how fresh. Tap it for "Which coffee?", a sheet with a picture and the state of each, instead of the phone's plain list.
2. Espresso or filter, and the machine, as today.
3. **What to change next**, as today.
4. **The map.** Each shot of this bag is a bead: across is the grind, on the same scale as the ring below it, up is bitter, down is sour, and the band in the middle is balanced. A line joins them in order. An open ring marks the next shot at the pointer. The map turns with the ring, because it is the same scale. So K sees what the ring can't say: finer went bitter, coarser went sour, and the next one goes in between.
5. The ring, the numbers, the flush, the drink, as today. The flush becomes one line with its explanation behind a tap, which makes the room for the map.

The map appears with the first shot. Screen readers get it as a sentence per shot. Filter has the same map.

Beads differ by colour and by place, and the sour and bitter ends are written out, so nobody has to tell the colours apart.

## History

The rows get K's photo and the coffee's colour. Above them, the last two weeks: one column per day, one bead per shot or brew in the colour of its taste.

## Motion (Emil's guides: choreograph and gestures)

| Where | What moves | How |
|---|---|---|
| Opening Beans, once per visit | Cards are put down one after the other: 0, 60, 105, 140 ms, then all at once. Each 22 px with a slight turn of its own | 320 ms, `--by-hand` |
| Pressing a card | The bag gives way under the thumb: 0.975 and a tilt of up to 2.5 degrees towards the finger | 120 ms in, 260 ms back |
| Card to coffee | The photo flies to its new place, and the card's colour grows out of the card to the edges of the screen | 380 ms, `--glide`; the way back is the same, shorter |
| A new photo | It develops like a print: pale and soft, then its colours. The card changes from the old colour to the new one at the same time | 900 ms, once |
| Freshness | The bean rolls along the track to today | 500 ms, once per visit |
| The map | The line is drawn from the first shot to the last, beads pop as it gets there, then the open ring pulses three times and rests | 700 ms in all; the pulse 2.4 s |
| Turning the ring | The map moves with the finger, 1:1 | direct |
| Heart | Fills from the middle, with a small jump | 260 ms, `--spring` |
| Finishing a bag | The card folds down and goes to the shelf | 300 ms |
| Sticker | Pressed on: from 1.4 to 1, with a turn | 240 ms, once, after the first balanced shot |

What doesn't move: the numbers of the recipe, the cards on coming back from a coffee, anything while K scrolls. Nothing waits for an animation before it can be tapped. With Reduce Motion only fades are left; the map still follows the finger.

## Data

- `Bean.photo?: { at, colour: { hue, chroma, deep } | null }`: there is a photo, and what colour it gave. The picture itself is in the new store `photos` (`{ id: <bean id>, image: <JPEG as text> }`). Text, not a file object, so it goes into the backup as it is.
- `Bean.buy_again?: boolean`: yes, no, or not said.
- "Use this again" is kept beside K's own grind (`localStorage`), because it is a choice for the next shot and not a record.
- Backup file version 5. Older files are read as before and have no photos.

Failure: a photo that can't be read or stored never stops a bag from being saved; the app says that the photo wasn't kept. A bean that should have a photo and has none in the store shows its label scene.

## Files

| File | New | What |
|---|---|---|
| `src/reader/colour.ts` | yes | The colour of a bag, from the pixels of a small copy. No browser needed, so it is tested directly |
| `src/reader/photo.ts` | | `keepPhoto(file, turn)`: the small JPEG and its colour |
| `src/storage/photos.ts` | yes | Save, change and remove a photo together with the bean |
| `src/app/freshness.ts` | yes | Day, state and words |
| `src/app/collection.ts` | yes | Coffees with their bag, their lines, chips, order and search |
| `src/app/shotMap.ts` | yes | Where each bead goes |
| `src/ui/BagCard.tsx`, `Window.tsx`, `Freshness.tsx`, `ShotMap.tsx`, `WhichCoffee.tsx` | yes | The pictures |
| `src/screens/Beans.tsx`, `Coffee.tsx` | yes | Take the place of `Bags.tsx` |
| `src/beans.css` | yes | The look of all of it |

No new packages.

## Checks

- Tests first for colour, freshness, collection, map, storage and backup. All golden cases unchanged.
- Colour on the 16 made-up bag photos of part 2, good and bad light.
- Contrast on every card colour: all hues, both modes, by measuring the pixels.
- Every screen in light and dark at 402x874, 320 px wide, with text at 200%, and with Reduce Motion.
- 60 coffees with photos: opening the tab and scrolling it.
- Updating from the live version with data in it; a backup with photos out and in again.
- impeccable's critique, audit and polish at the end; Emil's review of every animation.

## Not in this part

- Folders K fills by hand: the chips do that without the work.
- A wish list of coffees to buy, and sharing a card as a picture: possible later.
- Scaling a recipe. The V60 Switch 02 is full with the 250 g its recipes use, and a smaller cup needs its own rules for the grind, which the knowledge bank doesn't have. For espresso the basket decides, and the form takes any dose K used.
- Widgets, a watch app and live activities: a web app can't have them.
- Other brewers and grinders: the app is for K's own.
