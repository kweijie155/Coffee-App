# A collection of beans and a Dial in tab: design

Part 3, as it was built. Follows [bean pictures and motion](2026-12-23-bean-pictures-and-motion-design.md) (part 1) and [photo and recipes](2026-12-23-photo-and-recipes-design.md) (part 2).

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

The addresses stay (`/`, `/bags`), so nothing K saved or opened before breaks. Back leads to the screen before, whichever that was, and the tab K came from stays lit while a shot or a brew is open.

## The card of a coffee

Three versions were drawn with the app's own styles and made-up bags:

| | Idea | Verdict |
|---|---|---|
| **A** | **The card is the bag:** teeth and a seal at the top, folded sides, and a window with K's photo in it | **Chosen.** It is the app's own idea, grown out of the bag picture K asked for, and four of them read as a shelf in a shop |
| B | A flat card with a tilted print | Too close to Tazzina |
| C | The photo as a cover across the card | Half of the screen per coffee, and most bag photos are half kitchen counter |

On the card, from top to bottom: name, roaster, roast and process, how fresh it is, the window, then one line for espresso and one for filter with the grind, the amounts and how it tasted. A coffee that is dialed in has a round sticker on its window. A name is as large as its longest word allows, so no word is ever cut in two.

- Tap the card: the coffee's own page.
- Tap a line: the Dial in tab, with this coffee and this way of brewing.
- A coffee nobody has brewed yet has one line: "Espresso, not tried yet".

### Its colour

The card takes the colour of K's bag. When a photo is kept, the app works out once which colour covers most of the bag, leaving out what is also at the edges of the photo (the counter), and saves its hue, how strong it is and how light. `src/app/tone.ts` turns that into the shades of the card, its text and its lines, for light and dark mode. A test goes through all hues: names have a contrast of 7:1 or better, the quieter text 4.5:1.

A white or grey bag has no colour to take. Then, and without a photo, the card has the colour of the coffee's process, as in part 1: washed blue, natural coral, honey amber, experimental violet, wet-hulled green.

Without a photo, the window shows the label scene of part 1 instead, larger. The window is 3 by 4, like most bag photos.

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

**Collections that fill themselves.** Tazzina has folders you fill by hand. Here the search button opens a panel with a search field, an order (last used, freshest, name) and chips made from what is there: Buy again, Dialed in, Espresso, Filter, a process, a country, a flavour. A chip appears only when it would leave some coffees out and some in. Eight show, and "More" has the rest. The chosen chip stays in view under the title with a cross to remove it.

**Would you buy it again?** The page of a finished coffee asks it, with Yes, No and Not sure, and the answer can be changed there later. Yes gives the heart, which can also be tapped at any time. Buying a coffee K said No to shows that in the form.

## The page of a coffee

1. The top is the opened bag: large photo, name, roaster, roast and process, flavours, on the coffee's colour. The heart ("Buy again") is above it, the camera is on the photo. A tap on the photo shows it large, with "New photo" and "Remove".
2. **How fresh it is**, inside the bag: a hill with the days of rest, the best days and what comes after, and a bean on the day it is now.
3. **A ticket for espresso and one for filter.** Dialed in: the settings that were balanced, and "Use again". Not yet: the last ones, and "Dial in". One ticket does the work of the two buttons and the "What worked" of the first plan.
4. **Its shots and brews**, linked, bag by bag. The map of the shots is only on the Dial in tab, where its ring is.
5. Its bags, with the freezer and "Finish bag". A bag that nothing was made with can be deleted, for one that was added by mistake; its coffee goes with it when it was the only bag. A bag with shots or brews can't: they belong to it, and the app has learned from them. Then its recipes, one row for espresso and one for filter, and the facts from the label.

The age that counts for the grind (warm rooms age beans faster) isn't here: two ages on one page read like a mistake. It is in the recipe's details under Dial in, where it explains the grind.

### Use again

Tazzina lets you go back in the history to the brew that worked. Here one tap puts that shot's dose, yield, grind, preset and flush on the Dial in tab, marked as "Your shot of 12 Dec", with a way back to the app's own suggestion. It holds until the next shot of the bag, like a grind K sets on the ring. The next suggestion then starts from what K really used. That is how the engine works already.

Beans flow faster as they age. So the grind moves with the days between that shot and now, by the same rule as any other next shot, and the app says so with its reason. It also says what else is different now, such as another way of feeding the grinder or another paper.

Only which shot it is gets stored. A correction to that shot counts here too, and a deleted one is forgotten.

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

Words: "Let it rest 3 more days", "Best in 2 days", "At its best, 12 days left", "At its best, last day", "Past its peak", "Frozen on day 5". Below the hill it says why. For a coffee past its peak: "Still good to drink: it flows faster as it ages, so expect to grind a little finer."

## The Dial in tab

1. **The coffee**, on its own colour: photo, name, how fresh. A tap on the name opens "Which coffee?", a sheet with a picture and the state of each, instead of the phone's plain list. A tap on the photo opens the coffee's page.
2. Espresso or filter, and the machine, as before.
3. **What to change next**, as before.
4. **The map.** Each shot of this bag is a bead: across is the grind, on the same scale as the ring below it, up is bitter, down is sour, and the band in the middle is balanced. A line joins them in order. An open ring marks the next shot. K turns the scale, and the map with it, under a needle that stands still. So K sees what the ring can't say: finer went bitter, coarser went sour, and the next one goes in between. A choked shot has no taste to place it by, so its bead sits down by the ring.
5. The ring, the numbers, the drink, as before. The flush is one line with its explanation behind a tap, which makes the room for the map.
6. A row such as "5 shots of this coffee" leads to the coffee's page.

The map appears with the first shot. Screen readers get it as a sentence per shot. Filter has the same map.

Beads differ by colour and by place, and the sour and bitter ends are written out, so nobody has to tell the colours apart.

## History

The rows have the drawn bag in the coffee's own colour, not K's photo: a phone unpacks a photo to about 3 MB, and a long list of them would be too much for it. Photos are on the cards, on the coffee's page and in the Dial in tab.

Above the rows, the last two weeks: the days go from left to right, and each cup is a bead, placed by its taste as on the map. A tap opens the cup nearest to the finger. The days have names, and every row leads to its shot, as before.

## Motion (Emil's guides: animate, choreograph, gestures, mobile-native)

| Where | What moves | How |
|---|---|---|
| Opening Beans | The first three cards are put down one after the other (40, 100 and 145 ms), each 26 px and a little crooked | 380 ms, `--ease` |
| Freshness | The bean rolls to today, along the line on a card and up the hill on the coffee's page | 620 and 760 ms, `--by-hand` |
| Pressing a card | The bag gives way under the thumb: 0.975 and a tilt of up to 2.5 degrees towards the finger | 110 ms in, 260 ms back |
| Card to coffee | The bag itself comes up and unfolds into the page, and the photo grows with it. On the way back it folds up into its place in the row | 380 ms, back 300 ms, `--glide` |
| A new photo | It develops like a print: pale and soft, then its colours. The bag changes from its old colour to the new one at the same time | 1100 ms, once |
| Search, order, chips, the freezer | What stays glides to its new place, what is new comes in, what goes fades first | 380, 260 and 140 ms |
| The map | The line goes on from the last shot K saw, new beads pop as it gets there, then the open ring says three times where to go next | 160 ms and 110 ms for each new shot, up to five; the ring 3 times 800 ms |
| Turning the ring | The map moves with the finger, 1:1 | direct |
| Another coffee | Its bag is put down where the last one was lifted away | 200 ms out, 280 ms in |
| The last two weeks | The beads come out from the first day to today. One held under the finger grows | 360 ms each, over 440 ms |
| Heart | Fills from the middle, a little too far, and settles | 300 ms, `--spring` |
| Sticker | Pressed on: from 1.5 to 1, with a turn | 260 ms, once, after the first balanced cup |
| A ticket | Its stub gives way before it is torn off | 80 ms in, 260 ms back |

What doesn't move: the numbers of the recipe, the cards on coming back from a coffee, anything while K scrolls. Nothing waits for an animation before it can be tapped. With Reduce Motion only fades are left; the map still follows the finger.

## Data

- `Bean.photo?: { at, colour: { hue, chroma, light } | null }`: there is a photo, and what colour it gave. The picture itself is in the new store `photos` (`{ id: <bean id>, image: <JPEG as text> }`). Text, not a file object, so it goes into the backup as it is.
- `Bean.buy_again?: boolean`: yes, no, or not said.
- "Use again" is kept beside K's own grind (`localStorage`), because it is a choice for the next shot and not a record.
- Backup file version 5. Older files are read as before and have no photos.

Failure: a photo that can't be read or stored never stops a bag from being saved; the app says that the photo wasn't kept. A bean that should have a photo and has none in the store shows its label scene. A photo is loaded once, however often it is on the screen.

## Files

| File | New | What |
|---|---|---|
| `src/reader/colour.ts` | yes | The colour of a bag, from the pixels of a small copy. No browser needed, so it is tested directly |
| `src/reader/photo.ts` | | `keepPhoto(file)`: the small JPEG and its colour |
| `src/storage/photos.ts`, `src/app/photo.ts` | yes | Save, change and remove a photo together with the bean; load it once |
| `src/app/tone.ts` | yes | The shades of a card from the colour of a bag |
| `src/app/freshness.ts` | yes | Day, state and words, the line and the hill |
| `src/app/collection.ts` | yes | Coffees with their bag, their lines, chips, order and search |
| `src/app/repeat.ts` | yes | "Use again" |
| `src/app/shotMap.ts`, `src/app/lastDays.ts` | yes | Where each bead goes, on the map and in the last two weeks |
| `src/app/fit.ts` | yes | How large a name can be |
| `src/ui/BagCard.tsx`, `Window.tsx`, `Freshness.tsx`, `Ticket.tsx`, `ShotMap.tsx`, `WhichCoffee.tsx`, `LastDays.tsx` | yes | The pictures |
| `src/ui/DialRing.tsx`, `src/ui/glide.ts` | | The ring takes the map along; what moves when a list changes |
| `src/screens/Beans.tsx`, `Coffee.tsx`, `DialIn.tsx` | yes | Take the place of `Bags.tsx` and `Today.tsx` |
| `src/beans.css` | yes | The look of all of it |

No new packages.

## Checks

- Tests first for colour, freshness, collection, map, storage and backup. All golden cases unchanged.
- Colour on the 16 made-up bag photos of part 2, good and bad light.
- Contrast on every card colour: all hues, both modes, by measuring the pixels.
- Every screen in light and dark at 402x874, 320 px wide, with text at 200%, and with Reduce Motion.
- 60 coffees with photos: opening the tab and scrolling it.
- Updating from the live version with data in it; a backup with photos out and in again.
- impeccable's critique, audit and polish at the end; Emil's review of every animation. The results are below.

## Review

Done by the one who built it, with the skills K named. So read the scores as a checklist, not as a jury.

### impeccable: critique, 33 of 40

| Heuristic (0-4) | Score | Why not more |
|---|---|---|
| Visibility of system status | 4 | |
| Match with the real world | 4 | |
| User control and freedom | 3 | A shot, a brew and a bag are deleted after a question, without Undo |
| Consistency and standards | 3 | The Dial in tab is reached from a line on a card, a ticket and a row, and each looks different |
| Error prevention | 3 | A typing mistake in a roaster's name makes a second roaster |
| Recognition rather than recall | 4 | |
| Flexibility and efficiency | 3 | No way to act on several coffees at once |
| Aesthetic and minimalist design | 3 | The page of a coffee with many shots is long |
| Help with errors | 3 | |
| Help and explanations | 3 | They are behind folds, so K has to look for them |

Three people were walked through it: K at the machine with one hand, someone who has never dialed in, and someone with 73 coffees and a name of 64 letters.

### impeccable: audit, 18 of 20

| Area (0-4) | Score | Measured |
|---|---|---|
| Accessibility | 3 | axe on 77 states in light and as many in dark, every touch target, and the contrast of every text by its pixels. Not tried with VoiceOver on a real phone |
| Performance | 3 | With the processor slowed down four times: 13 coffees, every tap on the screen within 123 ms. 73 coffees, tabs within 88 ms, search and chips within 211 ms, closing a coffee in 400 ms |
| Colours and dark mode | 4 | |
| Small screens and large text | 4 | 320 px wide, and text at 200% |
| Built as designed | 4 | Its detector found only things that are meant: the soft bounce of buttons, purple for experimental coffees, the ribs of the seal, the map above its ring |

### Found and fixed

| | Found | Now |
|---|---|---|
| High | Under a large photo of a dark bag, the title and the buttons were white on white | The sheet no longer takes the colours of the bag |
| High | A tap on one bead of the last two weeks could open the one beside it | The one nearest to the finger opens |
| Medium | A coffee added by mistake stayed for good | It can be deleted while nothing was made with it |
| Medium | The page of a coffee gave two ages | One. The other explains the grind, in the recipe's details |
| Medium | The two rows for recipes read the same | They are called Espresso and Filter |
| Medium | From a shot to its coffee: a text link, 20 px high | The bag and the name on top are the link |
| Low | No tab was lit on a shot's page | The tab K came from stays lit |
| Low | A photo that is on the screen twice was loaded twice | Once |

### Emil: every new movement

| Before | After | Why |
|---|---|---|
| Tab icons at 460, 460, 620 and 700 ms (`src/motion.css:142`) | 460 ms for all four | K sees them dozens of times a day, and four speeds in one bar look like a mistake |
| The heart empties with the same bounce as it fills (`src/motion.css:249`) | 160 ms, `ease-out` | What goes is quicker than what comes, and doesn't bounce |

Longer than 300 ms, on purpose: a card is a third of the screen and moves like a sheet (380 ms). The bean on its line, the line of the map and the beads explain something, and are over before K has read the words beside them. A new photo develops in 1100 ms, once. While it does, the bag changes colour, which the graphics chip can't do alone: measured at 60 pictures a second with the processor slowed down four times.

Nothing starts from a size of zero, nothing on a button begins slowly, no movement needs a mouse, and what K can tap quickly (hearts, chips, filters, the ring) can turn round halfway. With Reduce Motion only fades are left.

**Approve.**

## Not in this part

- Folders K fills by hand: the chips do that without the work.
- A wish list of coffees to buy, and sharing a card as a picture: possible later.
- Scaling a recipe. The V60 Switch 02 is full with the 250 g its recipes use, and a smaller cup needs its own rules for the grind, which the knowledge bank doesn't have. For espresso the basket decides, and the form takes any dose K used.
- Widgets, a watch app and live activities: a web app can't have them.
- Other brewers and grinders: the app is for K's own.
