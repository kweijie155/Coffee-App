# Recipes without Claude, photos of the beans, and the best of three espresso apps: design

Part 4. Follows [beans and Dial in](2026-12-28-beans-and-dial-in-design.md) (part 3). The big animation round K asked for in the same message is part 5 and gets its own design.

## What K asked

> Remove this, I don't want to use Claude api to search for recipe. If there are alternatives ways to search, revise it. Else remove it from the app.
>
> [Espresso Metrix, Dialed In, Vurr] Use superpowers to plan. Use relevant research skills and learn the best and what's missing from these apps and make the function available for my app. Also, what function can we add that any of those apps don't have? Are you able allow the app to take a photo of beans? Merge to live and publish, summarize what's changed.

"This" is the empty space on the Recipes screen: a drawing, "See how others brew it", and a button that needs Claude.

## What the three apps do

Their pages can't be opened from here. A web search returns their own text (App Store pages, websites, guides), and this goes by that. Nothing of their artwork or layout is copied.

| Function | Vurr | Dialed In | Espresso Metrix | K's app before | Now |
|---|---|---|---|---|---|
| The grind on the grinder's own scale, learned from each shot | yes | | | yes, with reasons | |
| Reads a bag with the camera | yes | | | yes, on the phone | camera opens straight away |
| How fresh, and the best days | yes | yes | by roast week | yes | also as chips, and "best from today" |
| Upkeep: when to backflush and brush, with counters | | yes | | only "record it" | **new** |
| Monthly recap, to share as a picture | | yes | | last two weeks only | **new** |
| Share a recipe | | link or QR code | | | **new**, as text any app can read |
| The shot that worked as a reference | | | yes | yes, "Use again" | also to compare with |
| Compare shots, one change at a time | | | a guide about it | | **new**, a real screen |
| First shot of the day runs differently | yes | | | counts half | **new**, K's own number for it |
| Guided pour-over | | yes | | yes | |
| Widgets, Apple Watch, Siri, Lock Screen | yes | yes | | | not possible for a web app |

What none of the three has, and this adds:

1. **The timer hears the pump.** Both hands stay on the machine: the clock starts and stops itself.
2. **How dark are these beans?** A photo of the beans next to white paper gives a rough roast level, and puts all of K's beans in a row from light to dark.
3. **What if?** While K turns the ring, the app says how long the shot would take there.
4. **When to buy the next bag.** How many cups are left, when the bag is empty, and when the next one has to be here to be rested in time.
5. **A map of where the coffees grew.**
6. **What your log says.** Short findings from K's own shots, each with how many shots it rests on.

## 1. Recipes without Claude

Three other ways were weighed:

| | Idea | Verdict |
|---|---|---|
| **A** | **A library inside the app:** recipes that roasters, champions and baristas published, with their source, matched to the coffee | **Chosen.** Free, instant, works offline, nothing to set up, and the same answer every time |
| B | A search engine's API | Needs a key and a helper too, so nothing is won |
| C | Reading other recipe sites straight from the app | Browsers don't allow it, and it breaks when a site changes |

A page K finds alone still works: **Search the web** opens K's browser with the words filled in, and the box for pasted text reads what K copies there. That part was there already.

### The library

`docs/knowledge-bank/data/recipe_library.json`. About 15 for espresso and 13 for filter. Each has the same fields as a recipe K adds, in their own numbers and with their own grinder setting, a link to the page, a `tag`, and what it suits: roast levels, processes, origins, and what it is good for (sweeter, brighter, more body, cleaner, quick, with milk). What it suits is tagged on its own, because that is often this app's judgement and not theirs.

The converter stays as it is: one tap adds a recipe to the coffee, and its card shows theirs beside what it becomes on K's gear.

### Which ones fit a coffee

A pure function, `suggest`. In this order: made for this coffee, from this roaster, for a coffee from the same country, for this roast level, for this process, for K's brewer. Then it leaves out what is nearly the same as one it already chose, so the three it shows are three different ideas and not three times 1:2 in 30 s. Each one says in a few words why it is there.

### On the screen

- The empty space with the drawing goes. In its place, **Other ways to brew it**: three recipes for this coffee, each with its name, its numbers, why it is there, and a plus.
- **Find a recipe** opens a sheet: a search field over the whole library, chips for what it should be good for, and the list. Below it "Not here?": search the web, paste a recipe, and copy a question for any chat app, for K who has one. The app itself sends nothing.
- Everything that searched with Claude is taken out of the app and out of the helper program. The helper stays only for reading a bag the phone can't read. It is off unless K sets it up, and K decides whether it goes too.
- Recipes K added before stay as they are.

## 2. Photos

### The camera

One button opened the phone's menu, with "Take Photo" as its second line. Now there are two: **Take a photo** opens the camera at once, **Choose a photo** opens the library. In the form, on the page of a coffee and for the beans.

**A new bag from anywhere.** K wrote after the first round: "By photo I meant the bag of beans". So the camera button now stands on the Beans tab and in the list of coffees, beside "Add a bag", and is the first button on an empty screen. One tap, one photo, and the form is filled in. The page of a coffee shows the bag, and nothing in front of it.

### The beans themselves

*Only where the bag gives no roast level, since K's correction.*

Each coffee gets a second photo: its beans. It sits as a round dish beside the bag on the coffee's page. Kept and backed up like the photo of the bag.

**Their roast.** Put a few beans on white paper in daylight, without flash. The app finds the paper and the beans, and measures how light the beans are compared with the paper, so a yellow lamp or a dark photo changes little. From that comes one of four levels (light, medium, medium-dark, dark), as chapter 08 asks. It is a rough guess, and the app says so:

- The label beats the photo (rule 10). For a coffee with a printed level the photo changes nothing.
- In the form, "Not on the bag? Take a photo of the beans" fills in the level and ticks "I'm guessing". The recipe is then shown as low-confidence, as with any guess.
- Without paper, or with too few beans, it says what to do differently instead of guessing.

**Light to dark.** All of K's photographed beans in one row, each at its place on the scale. "Darker than your Kochere" says more than a number, because the phone and the paper were the same. Coffees with a printed level stand out, so K can judge the guess.

No published test of phone photos with paper was found, so the limits between the levels are marked as heuristic. They sit in `bean_glossary.json`.

## 3. Upkeep

From chapter 12, which already has the intervals. They move into `docs/knowledge-bank/data/maintenance.json` with their tags:

| Job | Every | What the app does after "Done" |
|---|---|---|
| Brush the grinder | 7 days of use | Counts again |
| Backflush with detergent | 28 days of use | The next 2 shots teach nothing, as before |
| Soak the shower screen | 30 days of use | The same |
| Clean the burrs | 75 days of use | Starts calibration again, after a question, as before |
| Change the water filter | K sets it: it depends on the filter and the water | The next shot teaches nothing, as before |

- **Days of use, not days.** The sources say "with daily use". A week away from home isn't a week of coffee.
- Counting starts the first time this version is opened, so nothing is overdue on the first morning.
- A page **Upkeep** in Settings: what the machine and the grinder have done so far (shots, kilograms), and each job with a ring that fills up, when it was last done, how to do it, and why. K can change the number of days or switch a job off.
- On Dial in, one quiet line when something is due: "Time to brush the grinder", with **Done** and **Later**. Later waits until the next day.
- Descaling has no reminder. Rocket advises against it, and the page says so.

"Did something change?" in Settings stays for what isn't upkeep: swapped burrs, a reset dial, new water.

## 4. The month

`History` gets a card on top for the running month, and each month has a page: cups, days, the longest run of days, coffee used, how many were balanced, the usual ratio, the hour K makes most of them, the coffee of the month, and a calendar with one bean for each day, larger with more cups and in the colour of that day's roast. Below that, what K's log says.

**Share** draws the same page as a picture (1080 x 1350) and hands it to the phone's share sheet. Nothing is uploaded anywhere. The picture has no name on it.

## 5. Comparing, sharing, repeating

- **Compare** on a shot or a brew: beside it the last balanced one of that bag, or any other of the same coffee. What differs and by how much, and what is the same folded away. When more than one thing changed, it says that the taste can't be put down to one of them. It is a card on the page, not a panel, so it is there without a tap.
- **Share** on a recipe card and on the ticket of a balanced shot: the recipe as plain text, in the form this app reads back. A friend with the app can paste it, and anybody else can just read it.

## 6. What none of them has

### The timer hears the pump

The pump of the Appartamento TCA is a vibratory one. It strokes at the frequency of the mains, 50 times a second in Singapore, so its hum has peaks at 50, 100, 150 Hz and so on. The lever starts and stops it. That makes "pump on" the same moment as "lever up".

- On the timer screen: **Listen for the pump**. The phone asks for the microphone. The sound is only measured: nothing is recorded, kept or sent.
- It first learns how loud the room is, then waits for those peaks together. A voice, music or the grinder has its peaks elsewhere.
- Heard: the clock starts, set back by the time it took to be sure. Gone: it stops the same way, and the form opens. A run too short for a shot is a flush or the boiler filling up: the timer goes back to 0 and counts the wait after a flush.
- When something louder hides the pump, the clock runs on. The app never guesses when it stopped.
- The two buttons keep working all the time. If the app hears nothing, K taps as before.
- It is off until K tries it, and marked as a try-out: here it can only be tested with made-up sound.

### What if

A shot of this bag, its time and how strongly the grinder reacts (learned from K's shots, or the usual value) give the time at any other setting: the same formula that already works the other way round. While K turns the ring, the line beside it says "about 34 s here", and whether that is inside the window. Until K's own shots have shown how the grinder reacts, it says "roughly".

### When to buy the next bag

From the weight of the bag, what was used, and how much K uses a day (last 14 days): about how many cups are left, the day it will be empty, and the day by which the next bag has to be roasted so that its rest is over in time. On the coffee's page, and as a level on its bag. A bag without a weight has none of this. When the numbers are too thin (fewer than three days with a cup), it only says how much is left.

### Where they grew

A dotted map of the world on the Beans tab. Each origin K had a coffee from is lit, larger with more coffees. It opens a page: a tap flies to one of four parts of the world, where the names stand beside the places, and shows the coffees from there. For a place K had nothing from yet it says which regions can stand on a bag and how high it is grown, from the glossary.

### What your log says

Short findings, each with the number of shots behind it, and only when there are enough (`insights` in `espresso_rules.json`):

- how many shots a new bag takes until one is balanced;
- how much faster or slower the first shot of a session runs than the next one with the same settings;
- how many seconds one step on the dial is worth;
- on which days after roasting the balanced shots came;
- the ratio K likes per roast level.

They are only shown. The engine already uses what it can from them, and a first shot still counts half.

## Left out, and why

- Widgets, Apple Watch, Siri, Lock Screen timers, timed notifications: a web app can't have them.
- Learning from the weather (Vurr): it needs K's location and the internet, and Singapore's weather hardly changes.
- Several grinders and machines (Dialed In): K has one of each.
- A QR code for a recipe: the text does the same and can be read by people.
- Stars for a shot: the two questions about taste say more, and the app learns from them.

## Data

- `Bean.beans_photo?: { at, light, part }`. `light` is the lightness of the beans next to the paper (0-100), or null when it couldn't be measured. The level is worked out from it each time, so better limits later also count for old photos. `part` is where the beans are in the picture, as shares of its width and height, so the dish shows beans and not paper. The picture is in `photos` under `<bean id> beans`.
- Events: `maintenance` and `gear_changed` get `detail.job`. New type `upkeep` for the jobs that don't pause learning.
- Settings: `upkeep: { since, days: { [job]: number | null } }`. A number is K's own interval, null is switched off.
- Backup file version 6 has the photo of the beans, version 7 the upkeep. Older files are read as before.
- No new packages in the app.

## Checks

- Tests first for the library, matching and search, beans and paper, upkeep, recap, compare, what if, supply, findings and the pump. All golden cases unchanged.
- The library: every recipe has a source, reads back through the app's own text form, and converts without leaving the limits.
- Beans: drawn piles under white, yellow and dim light give the same level. Real photos under a free licence, if they can be had, to see whether it finds the beans.
- The pump: made-up sound with hum, room noise, a voice, a grinder and music, also through the browser's fake microphone.
- Every new screen in light and dark, at 402x874 and 320 px wide, with text at 200% and with Reduce Motion.
- Update from the live version with data in it, backup out and in, offline.
