# Coffee app: v1 spec

Version 1.0, 21 Dec 2026. Written from an interview with K. Builds on `CLAUDE.md` and knowledge bank v1.1 (`docs/knowledge-bank/`).

Where this spec and the knowledge bank disagree on a coffee rule, the knowledge bank and its JSON files win, except where section 9 lists a deliberate change to them.

## 1. What v1 does

An installable iPhone web app for K's home espresso and filter coffee.

1. K adds a bag with a photo of it, by pasting the label text, or by typing its details (dropdowns for roast level, process and origin). The app reads photos and text with `data/bean_glossary.json`, and keeps the photo with the coffee.
2. The app shows a starting espresso recipe for the Rocket Appartamento TCA and Sculptor 064S, and a filter recipe for the Hario Switch 02. K can use a recipe from elsewhere instead: one of the published recipes that come with the app, one from the bag, or one from a website. The app works out what it becomes on K's gear.
3. K pulls a shot with the app's timer, logs the taste on two axes, and gets one suggested change for the next shot, with the reason.
4. Over time the app learns K's grinder: an anchor setting, how many seconds each grind step moves a shot, and how bags drift as they age.
5. Every coffee K has had is in a collection, with its photo, how fresh it is, all its shots and brews, and the settings that worked.
6. The app looks back and ahead: what K's log says, each month as a picture, where the coffees grew, when to buy the next bag, and when the gear needs cleaning.

All data stays on the phone, and the app works without the internet. One thing needs it, once: the text reader for photos is downloaded with the first photo (section 5.3).

## 2. Decisions from the interview

| Topic | Decision |
|---|---|
| Phone | iPhone only (Safari, installed to the Home Screen) |
| UI framework | React, TypeScript, Vite |
| Hosting | GitHub Pages from the public repo `kweijie155/coffee-app`. Shot data never goes in the repo. The app holds no secrets, and there is no server behind it |
| Home screen | Active bag plus the next shot to pull |
| Open bags | Usually two or three at once; switching between them must be quick |
| Shot timing | The app's own timer: tap at lever up, at first drip, at lever down |
| Filter | Hario Switch 02 with Hario V60 tabbed papers. Recipe and brew log with feedback. The app's own recipe is the Hoffmann Switch; others can be added for each coffee (section 6.6) |
| Required bean fields | Roast level, process, roast date. Strict: no "not on bag" option |
| Roast certainty | An "I'm guessing" tick box next to roast level |
| Repeat bags | Typing a known roaster lists that roaster's past coffees; picking one copies everything except the roast date |
| Paste box | Fills only empty fields, shows the words it matched, lists what it ignored |
| Backups | JSON export, with a reminder banner when the last export is over 7 days old |
| Devices | iPhone only. Import replaces everything, after a safety export |
| Onboarding | Basket step required; storage temperature and taste calibration skippable |
| Taste calibration | Exercise B (reference cups) only |
| Anchor | The app asks to confirm before saving a balanced shot as the grinder anchor |
| Feed method | Slow feed with the motor running (default; dump is still selectable) |
| Extras in v1 | Milk and iced drink tag. Not in v1: maintenance log (built later, section 4.12), fast-flow mode, refractometer |
| Learning in v1 | Basics (anchor, per-bag dialed setting, grinder sensitivity, aging, guardrails), plus similar-coffee start and preferred ratio per roast level. Not in v1: modifier re-weighting |
| Milestones | Five small ones (section 10) |

## 3. Platform and stack

| Piece | Choice | Why |
|---|---|---|
| App type | PWA (installable web app) | One codebase, no App Store, works offline once installed |
| Language and build | TypeScript, Vite | Types catch mistakes early; Vite is the standard fast dev server and bundler |
| UI | React with plain CSS (one stylesheet, CSS variables) | React has the most help online. No component library: native `<select>` and date inputs give the iPhone's own wheel pickers for free |
| Navigation | React Router with `HashRouter` | GitHub Pages can't route clean URLs, so `/#/bags` style links avoid 404s on refresh |
| Local storage | IndexedDB through Dexie | Raw IndexedDB is awkward to use; Dexie is the best-known wrapper and handles schema upgrades |
| Offline and install | `vite-plugin-pwa` | Generates the manifest and service worker from config |
| Photo reading | PaddleOCR v6 tiny on ONNX Runtime Web, in a worker | Free, needs no account, works offline, and the photo never leaves the phone. Of the readers tried it got the most right for its size (`docs/superpowers/specs/2026-12-23-photo-and-recipes-design.md`) |
| Validation | Ajv against `docs/knowledge-bank/data/schemas.json` | Checks imports and engine outputs against the existing schemas |
| Tests | Vitest, `fake-indexeddb` for storage tests, Playwright for screenshots | Vitest shares Vite's config; Playwright is already installed in Claude Code sessions |
| Deploy | GitHub Actions: test, build, publish to Pages on every merge to `main` | Free, and a failing test blocks the deploy |

### How the engine reads the rules

- The engine is a set of pure TypeScript functions in `src/engine/` with no React or storage code inside.
- It imports the JSON files straight from `docs/knowledge-bank/data/`. Vite bundles them at build time, so there is one source of truth and the app works offline.
- Every engine function takes the rules as an argument, so tests can pass in modified rules.
- Coffee numbers live only in those JSON files (`CLAUDE.md`). App behaviour that is not coffee, such as the 7-day backup reminder, lives in `src/config.ts`.

### iPhone specifics

- On iPhone, a Safari tab and the Home Screen app keep separate data. The app detects when it isn't installed (`display-mode: standalone`) and shows Add to Home Screen steps before onboarding.
- Safari doesn't apply its 7-day storage limit to Home Screen apps. Data is still lost if K deletes the app icon, clears Safari website data, or the phone runs very low on storage. That is why backups matter (section 8).
- The app calls `navigator.storage.persist()` once, after install.
- The shot and brew timers hold a screen wake lock so the phone doesn't sleep mid-shot.
- Safari zooms in on a field whose text is under 16 px, and stays zoomed in afterwards. So fields are never smaller than 16 px, whatever text size K has set. Pinching still zooms; double tapping doesn't.
- Safari draws a scroll bar beside any page that scrolls, and a page can't turn it off. It leaves the bar out for a scrolling area inside a page. So the page itself stays still and the app scrolls inside `#root` (`src/app/scroll.ts`), which also starts each screen at its top and finds a list where it was after going back.
- iPhone photos are HEIC, which only the phone itself can open. The app draws every photo on a canvas before it is read or sent, at most 2,000 px on its long side. The copy it keeps is 1,000 px, about 100 kB, and without the place and time hidden in the original.
- Opening the microphone can stop music from another app, and buttons can't be felt while it is on. In an app on the Home Screen the phone asks for it again each time the app is opened. The sound has to come unprocessed (`echoCancellation`, `noiseSuppression` and `autoGainControl` off), because what a phone does for calls takes the hum of the pump for noise.
- A button can open the camera straight away (`capture="environment"`), but then the phone doesn't offer the photos it already has. So there are always two buttons, **Take a photo** and **Choose a photo**.
- A phone unpacks a photo of that size to about 3 MB. So photos are on the cards, on a coffee's page and on Dial in, and never in a long list.
- The text reader's runtime asks for up to 4 GB of address space, which iPhones often refuse. `src/reader/worker.ts` asks for 256 MB, then 128 MB. If the phone still says no, the app says so and offers the other way: let the phone copy the text from the photo, and paste it.
- Screenshots in Claude Code sessions come from Chromium at an iPhone-sized viewport, not real Safari. K checks each milestone on the phone after deploy.

## 4. Screens and user flow

### 4.1 Navigation

A bottom tab bar with four tabs: **Dial in**, **Beans**, **History**, **Settings**. The app opens on Dial in. Onboarding runs before the tabs on first launch.

Back leads to the screen K came from, whichever that was, and the list is where it was left. While a shot or a brew is open, the tab K came from stays lit.

### 4.2 Daily espresso flow

1. Open the app. **Dial in** shows the coffee in use, on the colour of its bag: name, how fresh it is, photo. Tap the name for **Which coffee?**, a sheet with a picture and the state of each open bag. Tap the photo for the coffee's page. The app remembers for each bag whether K last made espresso or filter, and which drink.
2. Optional: tap **Machine on**. The button then counts down, "warm in 18 min", until `warmup_warning_below_min` is reached, and after that says how long the machine has been on. **Machine off** offers Undo for 10 s, and tapping **Machine on** in that time does the same, so a mis-tap doesn't restart the count.
3. Read the recipe card: grind, dose, yield, time window, preset and a one-line flush, all big enough to read from about 70 cm and all above **Pull shot**. To use another grind, slide the dial (section 6.1).
4. Pick the drink: Straight, Flat white, Latte, Cappuccino, Iced latte or Iced americano. For milk and iced drinks the card adds the preset's yield range for this dose, plus milk or ice grams and milk temperature, from `drink_presets`.
5. Tap **Pull shot**. Timer screen: the big button starts at lever up and stops at lever down. It says at which weight to lower the lever, 2 g before the yield, because the last drips still land in the cup (`stop_early_g`). It counts down to the time window ("Window in 9 s"). First drip is a separate, optional button, so missing it never costs the shot time. **Cancel** and **Start again** offer Undo for 10 s. With **Listen for the pump** on, the sound of the pump does both taps (section 4.13).
6. The shot form opens, pre-filled with the recipe. K gives the yield from the scale (one tap if it went as planned, - and + for 1 g steps, or typed), and rates the taste. What was used stands in one line, "Grind 1.60, 18 g in, preset 3, standard flush", and opens when something was done differently. Answers are saved as they are given.
7. The suggestion screen shows the one change, the new number in large type and why, the puck prep checklist, or "Dialed in".
8. **See the next recipe** goes to **Dial in**, where the recipe card now shows the next shot, and the map has a new bead (section 6.1).

If K leaves or the phone closes the app during steps 5 and 6, **Dial in** offers to go back to the unsaved shot, with its answers, or discard it.

- A shot is unsaved once the timer has run or any answer differs from what the form opened with. Opening the form alone doesn't count.
- There is room for one unsaved shot and one unsaved brew. **Pull shot** and **Start brew** ask before they throw one away.
- What K cleared stays empty. The timer only fills in a time when it measures one.
- The basket, puck screen, paper, room temperature, freezer state and open date are kept from the moment K tapped **Pull shot** or **Start brew**. Changing the settings before saving doesn't change them. The date is when the timer started, or when K chose to type the time.
- If saving fails, the form keeps every answer, says so above the button, and can be tried again.

### 4.3 Filter flow

The same loop as espresso, from an Espresso / Filter toggle on **Dial in**.

1. The card shows the grind, coffee, water, temperature and time, then how to get ready and the four steps of the recipe.
2. **Start brew** opens the brew timer. Tap **Start pouring** with the first pour. The timer says what to do now (pour, stir, open the valve), and what comes next and when. A drawing of the Switch shows how far to pour, when to stir and whether the valve is open. K's eyes are on the kettle then, so the speaker button turns on a chime for each step: two notes, or three to open the valve. It is off at first.
3. **Drained** stops it. The button shows once the valve is open; until then there is a small **Already done? Stop the timer** link, so a stray tap can't end a brew that is still steeping.
4. The brew form asks how it drained (fast, normal, slow or stalled) and the same two taste questions as espresso. The drain answer is filled in from the time, and K can change it.
5. The next screen shows one change and why, a different way to pour, or "Dialed in". **Dial in** then shows the next brew.

As with a shot, an unsaved brew waits on **Dial in** if K leaves or the phone closes the app, and **Cancel** and **Start again** offer Undo.

![A brew on the timer, sped up](docs/screenshots/brew-timer.gif)

### 4.4 Screens

| Screen | Contents | Milestone |
|---|---|---|
| Dial in | The coffee in use on its own colour; Espresso/Filter and Machine on in one row; recipe card with the map of the shots over the grinder's ring (section 6.1); banners (section 6.3); Pull shot or Start brew; backup reminder. Every number of the recipe is above the button, also with a two-line name | M3, filter M4, new in Beans and Dial in |
| Recipe details | "How this was worked out": every rule in `rule_trace` with its effect and confidence tag, the anchor in use, effective bag age, confidence | M3 |
| Shot timer | Full screen. One big button: Lever up, then Lever down. A second button for First drip. Live seconds, how long until the window, target window, the weight to lower the lever at and the yield. The whole background changes in the time window and again past it. **Listen for the pump** (section 4.13). "Type the time instead" link | M3 |
| Shot or brew | One that was saved: the coffee and its bag on top, which lead to the coffee's page, then what was used, how it tasted and what came next. Edit, use again, delete | M3, M4 |
| Shot form | Dose, grind, preset, flush level, feed method, drink, yield, time, first drip; two-axis taste; flags; cues; "How did you taste it?"; notes. No tab bar here, so a stray tap can't leave the form | M3 |
| Suggestion | One change with its reason, the new number in large type with the old one beside it, and for the grind the dial, turning from the old setting to the new one. Or the prep checklist, or Dialed in. In M5, the anchor confirm prompt | M3, M5 |
| Brew timer | Full screen. The time in minutes and seconds, the step to do now, a drawing of the brewer, what comes next, water, kettle and when it should be done. A button for the chime. "Type the time instead" link | M4 |
| Brew form | Time, drawdown, two-axis taste, flags, notes, and what was used (coffee, water, temperature, grind) | M4 |
| Next brew | One change with its reason, a way to pour, or Dialed in, and the filter anchor prompt | M4 |
| Beans | The collection (section 4.9): a card for each coffee with an open bag, the ones in the freezer, and a shelf for the finished ones. A panel to search, sort and pick a collection. Add a bag | M2, new in Beans and Dial in |
| Add or edit bag | Photo card with the text on the bag under it (section 5.3), roaster, bean fields (section 5). The roast level is picked from six beans and the process from five bags, and the picture beside **Save bag** builds itself | M2 |
| Where they grew | The map of the world with the places K had a coffee from, close up by a tap (section 4.11) |
| A coffee | The opened bag with photo, facts and how fresh it is; a ticket for espresso and one for filter; its shots and brews, bag by bag; its bags; its recipes; what the label says (section 4.9) | M2, new in Beans and Dial in |
| Recipes | For one coffee, espresso and filter apart: the app's own recipe, the one on the bag and the ones added. Each shows its numbers beside K's, the two grinder scales, why the numbers differ, its page and its steps. One is in use. **Other ways to brew it** offers three published recipes for this coffee, and **Find a recipe** looks through all of them or takes a pasted one (section 6.6) | Photos and recipes |
| History | A card for the running month (section 4.10). Then the last two weeks as a picture: a bead for each cup, higher when it was bitter and lower when it was sour. A tap opens it. Then all shots and brews by day, newest first: the coffee, how it tasted, what was used and the grind. Tap one to view or edit it. It opens with the newest 30, and the older ones follow while K scrolls, so a long log opens as fast as a short one | M3 |
| Settings | Gear (basket, feed method, espresso RPM, puck screen, optional chirp point), filter gear (brewer, paper), storage temperature, anchors and re-anchor, taste calibration, "burrs cleaned, reassembled or swapped", the look (light, dark or the same as the phone, section 4.8), backup export and import, knowledge bank version. | M2 to M5 |
| Upkeep | The jobs for the machine, the grinder and the water, how far each one is, how to do it, and **Done** (section 4.12) |
| Onboarding | Section 7 | M5 |
| Your saved coffees didn't open | In place of everything else when the phone doesn't open the app's data (section 8): **Try again**, what else can help, and not to delete the app |

### 4.5 The shot form in detail

- **Taste** (from `10-tasting-and-feedback.md`):
  - Extraction, five buttons: Very sour, A bit sour, Balanced, A bit bitter, Very bitter (-2 to +2).
  - Strength, five buttons: Weak to Intense (-2 to +2), with rising bars so the two rows don't look alike.
  - The middle answer is outlined as the goal. What each end tastes like is written under the row, from `help_table` in `tasting.json`, with a small drawing: a lemon slice for sour, dark chocolate for bitter.
- **Flags**, as chips: sour and bitter, drying, vegetal, harsh, salty, stale.
- **Cues**: spurts, one side runs faster, channeling seen. First drip time comes from the timer.
- **How did you taste it?** Straight spoonful, in the milk drink, or iced. This maps to `Taste.tasted_in`; milk and iced count half in learning. The form reminds K to taste a spoonful straight before adding milk.
- A **What do these mean?** link opens the help table from `10`. If taste calibration found sour and bitter swapped, the table shows on every taste prompt.
- UI text is plain English and uses hyphens for ranges ("43-47 g").

### 4.6 Motion, touch and sound

The app moves the way coffee and the equipment do: beans fall, grounds scatter, water pours, paper tears. The same act looks the same everywhere. What is pressed goes down, what is picked pops up, what is done is wiped clean, what is deleted is ground up, and a good shot throws beans.

Nothing waits for a movement to finish. A button works from the first moment, also while its screen is still arriving, and a change of screen is over in about a second. A number is right from the start: only the digits that changed roll over, on top of the new number, and none do while K turns the dial. The design is in `docs/superpowers/specs/2026-12-29-motion-everywhere-design.md`.

| Where | What moves |
|---|---|
| Opening the app | The bean of the icon drops and cracks open along its seam. The page breaks with it like two pieces of paper, and the first screen is behind them. All of it has the page's own colour, up to the strip behind the phone's clock (section 4.8) |
| From screen to screen | The old screen leaves while the new one arrives, from the side it belongs to. A coffee that is on both goes along: its small picture flies, and its card comes up and unfolds into the page. The pill under the tabs stretches to the next tab |
| Icons | Each of the 64 does what it stands for, when it is tapped or first seen: the kettle tips, the stopwatch runs round, the trash can opens its lid |
| Dial in | Another coffee: its bag is put down where the last one was lifted away, and the digits that differ roll over. Another drink is served along the counter and sloshes. **Machine on** steams, and its bar fills while the machine warms up |
| Grinder dial, on Dial in and after a shot or brew | A ring, like the one on the grinder. It turns from the old setting to the new one, once. Under K's thumb the pointer clicks against each mark and grounds fall out, coarser on the coarser settings. A flick carries on, it can be caught while it turns, and it always rests on a mark |
| Map of the shots | After a new shot its line goes on, the bead pops, and the open ring says three times where to go next |
| Shot timer | **Pull shot** grows into the lever button. After the first drip there are three drops, then a stream from both spouts, thinner and lighter as the shot runs, with splashes and crema where it lands. The colours of the time window spread out from the time itself. Stopped inside the window, the shot throws beans over the form |
| Taste questions | A cup beside them takes in every answer: a lemon or a chocolate jumps in, and the coffee turns lighter or darker. What is still missing shakes |
| After a shot or brew | It is printed like a receipt. The number that changes rolls from the old one to the new one |
| Brew timer | The brewer is put together piece by piece. A kettle pours in circles, the paper stays wet as high as the water has been, the coffee swells and bubbles between the first two pours, the spoon stirs, the ball drops when the valve opens, and the coffee streams and then drips into the server |
| Beans | The first cards are put down one after the other, and on each a bean rolls along to today. Light runs over the bags as K scrolls, rings of cups fill, stickers are pressed on, frost grows on what is in the freezer. When K searches, sorts or picks a collection, what stays glides to its new place |
| A coffee | The hill of its days is drawn and the bean rolls over it to today. The flavours pop up, beans pour into the jar for as much as is left, and it rattles when K taps it. The ticket K uses is torn off, **Buy again** throws beans, a new photo develops like a print |
| History and the month | Beans fall into their days, and the sums count along. From month to month the page is turned over like a calendar's |
| Where they grew | A ring of light runs out from home and wakes up each place it reaches. On the map a bean flies home from each, and a pin stands on the one K picked |
| Upkeep | **Done** does the job: it brushes, foams, soaks or swaps the part, and the ring runs back |
| Photo of the bag | A band of light goes over the photo, each line of text gets a frame that lights up when it has been read, and then the form fills in from top to bottom |
| Recipes | On the two scales the marker drops from their grinder's setting to the place on K's dial. **Use** turns the card to "In use" with a tick |
| Settings, set-up and taste check | Cards wake up row by row, ticks are written, and a bean rolls along the bar from step to step. The three cups change places, and lift at the end |
| Panels, folds, Undo | A panel follows the finger and closes with a swipe down, and what is in it follows a little late. All of them leave the way they came |
| While K only looks | Every few seconds one picture does something small: light runs over a bag, the coffee steams. Not just after a touch, never while a timer is open, and after a minute it rests |

**What stays still on purpose:** the time on both timers, words once they are there, the numbers K reads while grinding, and whatever is under K's finger.

- CSS and the browser's own animation functions, no animation library. `src/motion.css` holds how everything moves and `src/acts.css` what each icon does. `src/ui/ScreenChange.tsx` takes the old screen away and lets the pictures fly, `src/ui/scatter.ts` throws beans and grounds, `src/ui/Rolling.tsx` rolls the digits, and `src/ui/life.ts` is the still life.
- Only what is going on right now keeps moving: a running timer, a machine warming up. Everything else plays once and then rests.
- With Reduce Motion on in the iPhone's settings, things still fade and change colour, but nothing travels, rolls or loops, no beans fly, and the timer doesn't fill.
- After a swipe back, the phone has already moved the screen, so the app doesn't move it again.
- **A tap K can feel:** one for each mark of the dial, and one on the timers' big buttons (`src/app/feel.ts`, `src/ui/Felt.tsx`). An Android phone vibrates when a page asks. An iPhone doesn't let a page do that. The only tap it gives is the one of its own on/off switch under a real finger, so a see-through switch lies over the dial and those buttons. It depends on how Safari works today. If that changes, the taps stop and nothing else does.
- **Sound the app makes:** only in the brew timer, and only when K turns it on. Without a finger on the screen an iPhone can't be felt, so a step can only be heard. The chime plays over music and stays quiet when the phone is on silent. After the page was loaded again the button shows muted, because an iPhone only allows sound after a tap.

![Animations on three phones: the beans and a coffee's page, a shot from the lever to its receipt, and the month, the map and the upkeep](docs/screenshots/motion.gif)

### 4.7 A picture for every coffee

Each coffee has its own bag, so K can find it without reading. The picture is worked out from what K entered (`src/app/beanLook.ts`), so every coffee has one, also without a photo.

| What K entered | What the picture shows |
|---|---|
| Roast level | The colour of the bean on the label, from sand to nearly black. Dark beans shine, as oily ones do |
| Process | The bag and its label: washed is sand with water on the label, natural is terracotta with the bean in its cherry, honey is amber and dripping, experimental is plum with bubbles, wet-hulled is moss with leaves |
| Species | Robusta, liberica and excelsa have a rounder bean with a straight seam |
| Decaf, in the freezer, finished | A moon, a snowflake, faded |

- Each bean lies a little differently, worked out from the bag's id, so two alike can still be told apart.
- Nothing is said by the picture alone: roast level, process and state are always written beside it, and VoiceOver skips it.
- Tasting notes are chips with a small drawing for the kind of flavour (`src/app/flavours.ts`). A note the app doesn't know is a chip without one.
- All drawings are the app's own SVG. They are built into the app, so they work offline.

**K's own photo of the bag.** Each coffee can have one. The camera button beside "Add a bag" opens the camera from the Beans tab and from the list of coffees; on both empty screens it is the first button. The form then reads the photo, and keeps it without another question. On the coffee's page K can add one, change it or remove it, with Undo. When a photo can't be kept, the bag is saved anyway, and the coffee's page says so.

**When the bag gives no roast level,** the form offers a photo of the loose beans: a few of them on white paper. The photo then lies in a small dish in front of the bag, on the coffee's page and on its card. A coffee without one shows only its bag, because by "a photo of beans" K means the bag.

- The app compares the beans with the paper beside them, so the light in the room hardly matters (`src/reader/beans.ts`). It finds the paper and the beans itself, and says what to do when it can't: no white paper, no roasted beans, too dark.
- From that it says about how dark the roast is, in four steps: light, medium, medium-dark and dark (`roast_from_photo` in `bean_glossary.json`). A photo shows only the outside of the beans, and no phone camera is a colour meter, so the app always adds that this is rough.
- **Your coffees, light to dark** puts all dishes in a row. Next to each other, two coffees can be compared better than any one of them can be named.
- The recipe goes by the bag. Only where the bag says nothing does the level from the photo fill in the form, as a guess that K can change, and a label read later takes its place.

**Its colour.** From a photo the app works out once which colour covers most of the bag, leaving out what is also at the edges of the photo (`src/reader/colour.ts`). Then the bag has that colour, wherever the coffee is shown. A white or grey bag has none to give, and then it keeps the colour of its process. `src/app/tone.ts` makes the shades of a card from it, for the light and the dark look, and tones loud colours down, so that five bags look like one shelf. A test goes through all colours and checks that names have a contrast of 7:1 or better, and the quieter text 4.5:1.

### 4.8 The look

The app has the colours of its own icon: espresso and gold. Before, green buttons and turquoise bags pulled every screen towards cold colours, which coffee has none of.

| Role | Light look | Used for |
|---|---|---|
| Page and cards | Warm near-white, and white cards on a soft shadow | Everything K reads |
| Main button | Brown that melts into gold in the far corner | The one thing to tap on a screen |
| Accent | Bronze | Links, icons, focus |
| Dark panels | Espresso with a gold needle | The grinder's ring, the last two weeks, the maps |
| Timers | Gold in the window, brick red after it | The whole screen, so it can be seen from the machine |
| Green | Small, and never a button | A balanced cup, and a time that fits the recipe |

- **Light is the default,** also on a phone in dark mode. **Settings > Look** has Light, Dark and Same as phone (`src/app/look.ts`). The dark look has the same roles in near-black espresso.
- The styles ask `<html data-look="dark">` and never the phone. A few lines in `index.html` set it before anything is drawn, so the app doesn't open with a flash.
- **The strip behind the clock belongs to the phone.** On K's iPhone it has the page's colour from the first moment, and what is written about iOS 26 says that it doesn't follow every later change. So the opening is drawn on the page's colour too, in both looks. It was dark espresso before, and showed a step under the clock.
- **The gold stays past the words,** because cream words on gold can't be read. A wide button has more of it than a small one. Under K's finger it runs in further.
- Colour never says anything alone. The gold and the red of the timers also differ in how light they are, and the words change with them.
- All colours are variables at the top of `src/styles.css`. A test reads them from there (`src/app/palette.test.ts`): text has a contrast of 4.5:1 or better, the lines of fields 3:1, in both looks, and there is no turquoise in any style file. It also checks that the page, the phone's clock bar, the opening and the installed app have the same colour, and that no two variables share a name: once that took the shadow off every card without an error.

What was tried on the real screens before this was chosen: `docs/superpowers/specs/2026-12-29-espresso-and-gold-design.md`.

### 4.9 The collection of beans

**Beans** has one card for each coffee, not for each bag. Buy the same coffee again, and its card has the new bag, with all the shots of both behind it.

![The Beans tab, a coffee's page, Dial in with the map of the shots, and a shot](docs/screenshots/beans-and-dial-in.jpg)

- **The card is the bag:** the coffee's colour, a sealed top, a window with K's photo (or the label of section 4.7), the name, the roaster, roast and process, how fresh it is, then a line for espresso and one for filter with what worked, or what was tried last. A round sticker says it is dialed in, and a badge on the other corner has the number of cups that are left, in a ring that empties. A tap on the card opens the coffee. A tap on a line goes to **Dial in** with that coffee and that way of brewing.
- **Order of the page:** coffees with an open bag, last used first. Then the ones in the freezer, with frost on the window. Then a shelf with small bags for the finished ones, and a heart on those K would buy again.
- **Collections fill themselves.** The search button opens a panel with a search field, an order (last used, freshest, name) and chips made from what is there: buy again, at its best, resting, nearly empty, dialed in, espresso, filter, a process, a country, a flavour. A chip is there only when it leaves some coffees in and some out. The one K picks stays under the title, with a cross to take it off.

**The page of a coffee** starts with the same bag, opened. Then, in this order:

1. How fresh it is, as a hill: the days of rest, the best days (`peak_days` in `espresso_rules.json`), what comes after, and a bean on the day it is now. Days in the freezer don't count. No recipe number depends on it.
2. A ticket for espresso and one for filter. When dialed in, the settings that were balanced, and **Use again**. Before that, the last ones, and **Dial in**.
3. **What's left** (below), for the open bag.
4. Its shots and brews, bag by bag, as a trail: a dot for each, further left when the grind was finer, in the colour of its taste. The first 6, then **Show all**.
5. Its bags: freezer, **Finish bag**, and **Delete** for one that was added by mistake. That works only while nothing was made with it (section 5.5).
6. Its recipes, and the facts from the label.

**What's left** (`src/app/supply.ts`, numbers in `supply` in `espresso_rules.json`). A bag starts with the weight on the label, and every shot and brew takes its dose away.

- A jar shows how full it is, with the cups that are left (at K's usual dose) and the grams.
- **How long it lasts**, at the pace of the last two weeks. With cups on fewer than three different days the app doesn't guess.
- **The roast date for the next bag:** the last day that still gives it its days of rest before this one is empty. K can hold a bag in the shop against that date.
- **How many cups will come after the best days**, with the hint that the freezer stops the clock.
- **Weigh the beans** when the number isn't right, or when the bag has no weight. The app counts on from there.

On top of the **Beans** tab one line says the same for all open bags together, with what is in the freezer apart. It turns yellow when a bag has to be roasted by today. Nothing about this appears on **Dial in**.

**Use again** puts the settings of an earlier shot or brew back on Dial in (`src/app/repeat.ts`): from a ticket, or from the page of any shot. It holds until the next shot of that bag, and **Back to the app's next step** undoes it. The beans have aged since then and flow faster, so the grind moves by the same rule as for any other next shot. The app says so, and says what else is different now, such as another way of feeding the grinder.

**Compare** (`src/app/compareTwo.ts`) is on the page of every shot and brew: another one of the same coffee beside it, from any of its bags. First that is the last balanced one of the bag, or the one before; K can pick another.

- One sentence says what to make of it. When one thing changed, that is the likely reason for the taste. When more changed, the taste can't be put down to one of them. When nothing changed, the difference comes from the puck or the beans.
- The table has only what is different, with by how much. What is the same is folded away. Small differences count as the same (`same_inputs` and `small_miss` in the rule files), because nobody can weigh or pour more exactly than that.

**Share** (`src/app/share.ts`) hands a recipe to the phone's own share sheet as plain text: from a recipe card, from the ticket of a coffee that is dialed in, and from the page of a shot or a brew. Anybody can read it, and this app reads it back when it is pasted (section 6.6). It has the grinder and the machine in it, so the numbers can be converted. Nothing is uploaded, and there is no name on it. Where there is no share sheet, the text is copied.

### 4.10 The month, and what the log says

**The month.** On top of History is a card for the running month: a small calendar with a bean for each day with coffee, how many cups, and how many of them were balanced. It opens the month's own page (`/history/2026-12`), and the arrows there go to the months before and after.

- The page starts with a poster in the colour of the coffee K drank most. A calendar has one bean for each day, larger for more cups, in the colour of that day's roast. Then the numbers: balanced cups, the most days in a row, grams of coffee, the usual ratio, the hour with the most cups, and how many coffees. The coffee of the month is at the foot, with K's photo of its bag when there is one.
- **Share as a picture** makes the same poster as a file (1080 x 1350) on the phone and opens the share sheet. Nothing is uploaded, and K's name is not on it. Both come from one list of marks (`src/app/poster.ts`), so what K sees is what K sends.
- Below it are the coffees of that month, each with its cups.
- What counts as a cup: a shot or brew that was tasted. A choked shot is none, but its grams count.

**What your log says** (`src/app/insights.ts`, on the page of the running month). Short findings from the whole log, each with a small drawing and with how much is behind it:

- how many shots a new bag takes until one is balanced;
- how many days after roasting the balanced shots came;
- the ratio K likes for each roast level, next to where the app starts;
- how many seconds one step on the dial is worth;
- how much slower or faster the first shot of a session runs than the next one with the same settings.

Each one shows only with enough behind it (`insights` in `espresso_rules.json`). They are only for K to know: no recipe changes because of them. The engine learns in its own way (section 6.5).

### 4.11 Where they grew

At the end of the Beans tab is a map of the world in dots. A place K had a coffee from is lit, larger with more of them. The map opens a page of its own (`/bags/places`):

- **The whole world**, with how many of the app's 30 origins K has had, and four parts of the world with how many there. Under it: how many blends there are, and the coffees that have no origin yet, with a link to add it.
- **A part of the world.** A tap on the map or on one of the four flies there. The names stand on the map, and below it as buttons with the number of coffees.
- **A place.** K's coffees from there, each leading to its own page, with a heart on those K would buy again. For every place, also one K had nothing from yet: regions that can stand on a bag, and how high it is usually grown, from `bean_glossary.json`.
- The origin on a coffee's page leads here too.

The origins are the ones K can pick in the form. Sumatra, Java and Sulawesi are places of their own, and Vietnam is one place for both of its species. The outlines come from Natural Earth (public domain), made once into dots in `src/app/worldDots.ts`, so the map works offline and asks no server. No recipe uses any of this.

### 4.12 Upkeep

A card in Settings shows the job that comes first and opens all of them (`src/screens/Upkeep.tsx`, `src/app/upkeep.ts`). The jobs, their steps, their reasons and how often they are due are in `maintenance.json`, from chapter `12`.

- Most jobs count days of use, not days: a day with a shot for the machine, a day with a shot or a brew for the grinder. So a week away from home doesn't make a job due. The water filter counts months, and has no reminder until K sets one.
- Each job has a drawing that gets dirtier as the job comes closer, what it is good for, the steps, and **Done**, with Undo. K can record a day in the past, change the number, or have no reminder.
- One job that is due shows as a banner on Dial in, never more than one. **Later** means tomorrow.
- **Done** also does what learning needs: the first shots after a detergent backflush don't count, and new or cleaned burrs start calibration again after a question.

### 4.13 The timer hears the pump

A try-out, and off until K taps **Listen for the pump** on the shot timer, or ticks it in Settings.

- The pump of the Appartamento TCA is a vibratory one. It strikes once in every cycle of the mains (`machine.pump_sound` in `gear.json`: 50 times a second in Singapore). So its sound has peaks at 100, 150, 200 Hz and so on, as steady as the mains, with next to nothing between them. The lever switches it, so the pump's start is lever up and its end is lever down.
- `src/app/pump.ts` looks at the last third of a second of sound, 20 times a second. At least five of those peaks have to stand out, with neighbours among them, for 0.4 s, and they have to be louder than the room was before. The clock is then set back to when it really started. It stops the same way, and the form opens without a tap.
- A run too short for a shot to learn from (`guardrails.no_sensitivity_update_if_time_s_outside`) was a flush, or the boiler filling up. The timer goes back to 0 and counts the wait after a flush (`tca_mapping.rebound_wait_s`). **It was a shot** takes it after all.
- When something louder hides the pump, such as the steam wand, the timer runs on. If the pump stopped meanwhile, the app says that it couldn't hear when, and asks for a tap.
- The buttons work all the time, and a tap counts more than what the app hears. When the phone doesn't allow the microphone, or nothing comes from it, the app says so.
- The sound is measured and forgotten at once: nothing is recorded, kept or sent. The microphone is only on while the shot timer is open. The bars beside the ear show what it hears.
- Tested with made-up pumps, over 700 real recordings of rooms, water, dishes and voices: none of those alone started the timer. With the pump as loud as the noise it was right in 48 of 48 runs, within 0.3 s. When the noise was 10 dB louder it mostly missed the start, and once it stopped too early. It has not heard a real Appartamento yet.

## 5. Bean entry

A coffee (**Bean**) is separate from a purchase (**Bag**). Buying the same coffee again creates a new Bag of the existing Bean.

### 5.1 Fields

Required (strict; the form won't save without them):

| Field | Input |
|---|---|
| Roast level | Dropdown: Very light, Light, Medium-light, Medium, Medium-dark, Dark. Next to it, an **I'm guessing** tick box (section 5.2) |
| Process | Dropdown: Washed, Natural, Honey, Experimental (anaerobic, carbonic, co-ferment...), Wet-hulled |
| Roast date | Date picker. Rejected if in the future or more than 365 days old (`date_rules`), with a message saying why |

Shown by default (optional):

- **Roaster**: autocomplete from saved roasters (section 5.4).
- **Coffee name**.
- **Origin**: dropdown listing every country in `origin_altitude_defaults_masl`, plus "Blend / several origins" and "Other".
- **Altitude**: min and max in masl. Picking an origin fills its default range, marked "typical for this origin" until K edits it. The bean then stores `defaulted_from_origin: true`. "Blend" and "Other" leave altitude empty, so no altitude modifier applies.
- **Decaf**: toggle.
- **Species**: Arabica by default, multi-select of Arabica, Robusta, Liberica, Excelsa. Picking "Vietnam (robusta)" pre-ticks Robusta (section 9).
- **Variety**: heirloom, Gesha, SL28 and so on, from `bean_glossary.json`. The usual ones for the picked origin show as chips, a menu holds the rest, and one that isn't listed can be typed. Stored as one line of text. No recipe number depends on it, and the form says so.
- **Tasting notes**: free text.
- **Bag weight**: grams.

Under **More details**: region, producer or farm, Agtron, intended use (filter, espresso, omni), roaster's recipe (free text; the app shows the recipes it can read in it, section 6.6), best before, notes.

### 5.2 How sure is the roast level?

- Default: printed on the bag, `roast_confidence` 0.9. With confidence at or above the 0.7 threshold, the engine halves the altitude and process nudges (overlap damping in `07`).
- **I'm guessing** ticked: `roast_confidence` 0.5, no damping, and the recipe shows a low-confidence banner.
- Both values come from the JSON (section 9). They match the golden cases, which use 0.9 and 0.5.
- While roast level is empty, or the box is ticked, the form shows a hint from `tasting_note_priors`, for example "Your tasting notes suggest Light". The hint never fills the field by itself.
- Intended use is stored but doesn't change the roast level, because K picks it directly.

### 5.3 Photo of the bag and label text

The card at the top of the form. `08` has the details of how a photo is read.

1. **Take a photo** opens the camera, and **Choose a photo** the photos on the phone. Several can be chosen at once, and **Other side** adds one later.
2. The phone reads the text itself (`src/reader/`). The first time, it downloads about 10 MB for that; after that it works offline. The photo isn't sent anywhere. The first one, of the front of the bag, is kept with the coffee (section 4.7).
3. The form fills in, and the card says what was read and what a recipe still needs. Fields the app isn't sure of are marked **Check this**.
4. **Something read wrong?**, folded under the photo, holds the text that was read. K can correct it and read it again, or put in the text that the phone itself copies: in Camera or Photos, press and hold the label text (Live Text), tap Copy All, then paste it here. Live Text also knows writing that the app's reader doesn't, such as Japanese kana and Thai. Without a photo, the same box is called **Or paste the text**.

When the roaster and the coffee turn out to be one K has bought before, the card offers a new bag of it (section 5.4).

How the text is read:

- The parser is a pure module (`src/parser/`) driven by `bean_glossary.json` and its `matching_rules`:
  - whole-word matches only
  - stoplist phrases removed first ("cool, dark place", "light body", "French press", "Ho Chi Minh City"...)
  - roast and process words count only inside a labelled field or within `context_window_chars` of a context word
  - `ea`, `co2` and `sugarcane` mean decaf only near "decaf"
  - honey counts as a process only next to a process word
  - which line comes first doesn't decide the process. A process line beats a process printed elsewhere, and an experimental step beats the others ("Washed" and "Anaerobic": anaerobic). Two others that disagree leave the process empty for K to pick. An experimental word away from the process line only gives a warning
  - "sun dried" means natural only when the label names no other process
  - "cinnamon" counts as a roast word only before "roast"
- Fields it reads:

  | Field | How |
  |---|---|
  | Roast level | Glossary, Agtron bands, katakana table |
  | Process | Glossary |
  | Roast date | `field_labels.roast_date` and `date_rules` |
  | Altitude | `field_labels.altitude`; feet converted to metres; ranges kept as min and max |
  | Origin | Country names from the origin list |
  | Variety | `field_labels.variety`; without a label, any variety in the list except words that also mean something else (`needs_label`: bourbon, java...) |
  | Decaf, species | Glossary, with the nearby-word rules above |
  | Intended use | `intended_use_hint` words |
  | Agtron | "Agtron 72" forms |
  | Tasting notes | A new `field_labels.tasting_notes` (section 9) |
  | Bag weight | "250 g", "1 kg" |
  | Best before | Stored as printed |
  | Roaster, coffee name, region, producer | `field_labels`, and without a label the words in `names` and `origin_regions`. From a photo, the biggest letters are taken as the coffee's name, to be checked |
  | Roaster's recipe | `src/parser/recipe.ts`, with the words in `recipe_labels` |

- Each parsed field carries `value`, `confidence` and `evidence`, as in `$defs.Field`. At or below `paste_confidence.check_at_or_below` the form asks K to check it.
- It fills only fields K hasn't typed. Each filled field gets a "from label" mark; tapping the mark shows the matched words.
- In the card, **3 words not used** opens a list that shows stoplist hits and words outside context, for example "'dark' in 'cool, dark place': not a roast level".
- Japanese katakana roast words (confidence 0.4) fill roast level with **I'm guessing** ticked.
- Dates:
  - Day-month order comes from the roaster's market, Singapore (DMY) by default.
  - Thai Buddhist Era and Taiwan Minguo years are converted.
  - When both numbers are 12 or less, the app asks with two buttons ("3 April 2026" or "4 March 2026"), the DMY reading first.
  - Best-before is never used as a roast date.
- Words from `special_cases.nanyang_kopi_roast` add a warning: the coating may gum the burrs, and this dial-in model doesn't fit these beans.
- Nothing is saved until K taps Save.

### 5.4 Roasters and repeat bags

- A **Roaster** record holds a name, a market (default SG, used for date order) and, from M5, roast corrections.
- Typing a known roaster's name shows **Their coffees**: name, origin, process, roast and last bought date.
  - **Pick a coffee**: the app creates a new Bag of that Bean. Every bean field is copied; only roast date and bag weight are asked. Until M5 the bag shows the previous bag's dialed grind as a hint. From M5 the recipe starts from it (section 6.5).
  - **New coffee**: keeps the roaster and starts a blank bean.
- Roast corrections (M5):
  - If K changes a bag's roast level after dialing it, and the original was "printed on bag", the roaster stores it, for example "this roaster's Medium behaves like Medium-light".
  - The coffee keeps its printed level as well as the corrected one, so a later correction lands on the right level.
  - The next time K picks that printed level for that roaster, the app offers the corrected level in one tap, with the reason.

### 5.5 Bags

- Status is Active, Frozen or Finished. Any number can be active; Dial in switches between them.
- Open date defaults to the day the bag first becomes active.
- Freezer: moving a bag in and out records dates, so frozen days count zero toward effective age. Shots pulled while the bag is in the freezer are logged with `bean_state: frozen`, which applies the frozen modifier.
- Finishing a bag: the coffee's page then asks whether K would buy it again (yes, no, not sure). Yes gives it a heart, which can be tapped at any time. When K adds a bag of a coffee that had a No, the form says so.
- Deleting a bag, after a question, works only while nothing was made with it. A coffee goes with its only bag, with its photo and its recipes, and so does a roaster that nothing else is from. A bag with shots or brews stays: they belong to it, and the app has learned from them.

## 6. Recipes, feedback and learning

The algorithm is `07-recommendation-engine.md`. This section only says how it appears in the app and what v1 includes.

### 6.1 Espresso recipe card

- Grind setting (to 0.05), dose, yield with range, and time window. Example: "18 g in, 45 g out (43-47 g), 29.5-34.5 s, grind 1.55".
- TCA preset and flush instruction, in one line. A tap opens why.
  - The flush depends on idle time: the full flush after `idle_threshold_min`, about a quarter after a shot within `recent_shot_window_min`. After a milk drink, the next shot is treated as idle (`after_steaming`).
  - No decimal degrees are shown for espresso. The app names the preset but doesn't show preset programming steps, because `06` says to confirm them against the manual first.
- RPM and feed method.
- If faster than X s and sour, go finer by N; if slower than Y s and bitter, go coarser.
- Banners and the rule trace (section 6.3).

**Changing the grind.** The grind is the number on the grinder's dial, so the card has "Grinder" beside it and a picture of the dial's ring under it. The rules live in `src/app/grind.ts`.

- Slide the ring left or right and it follows. It settles on the marks the recipes use (`recommended_resolution` in `gear.json`). A tap on **finer** or **coarser** moves one mark. VoiceOver and a keyboard get a normal slider. Swiping up or down on it scrolls the page and never changes the grind.
- The big number is then K's setting, an empty pointer marks the recipe's, and **Back to 1.35** undoes it. A small circle marks the last thing K ground. The words beside the number never change the ring's place, so it stays under the thumb.
- K's setting goes into the shot form as the grind used. The recipe itself doesn't change, and the shot keeps both.
- It counts until a shot of that bag is logged. The next suggestion starts from the grind that shot really used.
- With a chirp point saved, the dial stops before the burrs touch.
- The filter card slides too, and keeps its own setting for each bag until a brew of that bag is logged.

![Sliding the dial. The grey dot is the thumb](docs/screenshots/slide-grind.gif)

**What if.** Beside the ring the card says how long the shot would take where the ring stands, for example "Runs about 35 s", with a mark on a small scale and the recipe's time in green (`src/app/whatIf.ts`, `src/ui/ExpectedTime.tsx`).

- It starts from the last shot of the bag that says something about the grind, moved to how old the beans are today, and goes by how much one step changes the time (section 6.5). It is the sensitivity model of the next-shot rules, turned around.
- It says "roughly" until two of K's shots differ in the grind alone. Under 12 s and over 60 s it gives no number, because the app doesn't learn from such shots either.
- There is nothing without such a shot: on a new bag, after another dose or RPM, or when the last ones choked or pointed at the puck.
- It is only shown. The suggestion for the next shot doesn't use it.

**The map of the shots.** Over the ring, with the first shot of a bag (`src/app/shotMap.ts`, `src/ui/ShotMap.tsx`):

- Each shot of this bag, made with the recipe in use, is a bead. Across is its grind, on the same scale as the ring under it. Up is bitter, down is sour, and the band in the middle is balanced. A line joins them in order, and an open ring marks what the recipe says next.
- The map turns with the ring, under the needle. So K sees at once that finer went bitter and coarser went sour, and that the next one goes in between.
- A choked shot has no taste to place it by, so its mark sits down by the ring.
- Filter has the same map with its brews. VoiceOver reads it as a list, one line per shot.

**Finer, coarser or keep it.** The card says something about the grind at every stage, for espresso and filter:

- Beside the number: which way to turn the dial, "Go finer, from 1.60" or "Keep it as it is" (`src/app/compare.ts`). K has one grinder, so it stands wherever the last shot or brew left it. When that was another bag or the other kind of coffee, the line only says where: "Now at 9.50 (filter)". Then "go finer" can't stand under a headline that says "coarser".
- The very first shot or brew: start here, then log the taste, and what would make the app say finer or coarser.
- A new bag: how many steps finer or coarser it starts than the last coffee, and the main reason, for example "Start 2 steps finer. Roasted lighter than your last espresso."
- After a shot or brew: the one change to make. When that change isn't the grind, the card says to keep the grind as it is.
- Dialed in: repeat this. When the grind follows the beans, it says so: "Dialed in: 1.5 steps finer. The beans are 14 days older now."

### 6.2 Filter recipe card (Hario Switch 02, Hoffmann Switch)

This is the app's own recipe. Section 6.6 says what another one changes.

- Dose and water from the `hoffmann_switch` recipe.
- Water temperature from `water_temp_by_roast_c` and its modifiers, not the recipe's fixed 95 °C, as in `07` step 3.
- Grind: filter anchor + 0.1 × (roast + process + altitude offsets + the `hario_switch` brewer offset). Example: a medium washed bean before calibration gets 9.0 + 0.5 = 9.5.
- RPM from `filter_rules.rpm`, how to get ready (`prepare`), and the recipe steps in plain words (`say`).
- The total time is 2:15 plus the drawdown (`target_total`). It is what "fast", "normal" and "slow" are measured against.
- After a brew, the card shows the next one: the last brew's settings with one change (section 6.4).
- A longer steep and "water first" belong to the recipe from then on. The card, the timer, the total time and the next suggestion follow them (`steep_s` and `technique` in `BrewPlan`).

### 6.3 Banners and transparency

Banners shown under the card. Two of them also have a short tag at the top, where K sees it before the shot: Low confidence under the coffee's name, Uncalibrated beside the grind. Tapping a tag goes to its banner. A coffee that still has to rest says so under its name, with its day: "Day 5. Let it rest 3 more days":

| Banner | When |
|---|---|
| Uncalibrated | No anchor for this feed method (espresso), or for this brewer and paper (filter) |
| Low confidence | Roast level guessed |
| Rest warning | Days at room temperature since roasting below `min_rest_days` for the roast level. Days in the freezer don't count |
| Basket unknown | Run the coin test first (dose 18 g) |
| Warm-up | Machine on for less than 30 min |
| Taste not calibrated | Exercise B not done. Small, dismissible |

**How this was worked out** lists every `rule_trace` entry with its tag (`sourced`, `consensus`, `heuristic`, `sourced_direction`, `learned`). Learned rules say what they learned from, for example "from 6 shots of this bag".

The JSON's tags are richer than these five, for example `consensus_direction` or `sourced: Rao 2024`. The engine shows one of the five only when the tag starts with exactly that word and doesn't mention heuristic. Everything else shows as `heuristic`, so the app never claims more certainty than the JSON does. The original text is kept as `tag_detail`, which the details sheet shows. Each entry also says which recipe it belongs to (`espresso` or `filter`).

### 6.4 Feedback

- **Espresso**: the ordered `feedback_rules` in `espresso_rules.json`, first match wins.
  - Time is compared with the window computed from the shot's actual yield.
  - Each suggestion changes one variable and gives the reason, for example "Grind 2 steps finer. Ran 6 s fast and sour."
  - Rules with `next_if_still` remember their step. If the next shot matches the same rule after K applied the suggestion, the app moves to the next step. Each step has its own explanation (`explain_next`).
  - More than 5 s off the time window, the grind comes first, up to 6 steps, whatever the taste. A simply balanced cup is left alone.
  - An uneven puck gets the prep checklist, with the sign that led to it. If the next shot is still uneven, 2 steps coarser.
  - Temperature changes move one step at a time: another flush level first, then the next preset (`temperature_step`). "Hotter" is never cooler. A new preset waits until the machine is switched on again, and the card says so. Preset 4 is reached only under `preset_4_allowed_when`.
  - The fines-choke rule lowers the dose once per bag. The roast-defect advice (shorter, then cooler, then stop) holds for the whole run of vegetal shots.
  - Suggestions are worked out by replaying the bag's shots, never stored, so editing or deleting a shot corrects every later suggestion.
  - If K skips a suggestion, the next one doesn't add to it.
  - Each drink keeps its own usual yield. What the shots taught (say, a longer ratio) is added to it, within the lowest and highest ratio in the JSON. Milk and ice never make a dark roast's shot longer than that roast goes.
  - A drink's own flush level (light roasts in milk) comes and goes with the drink, but never undoes a temperature step K was told to take.
  - Preset 4 needs its warm-up time on every shot. Until then the card shows preset 3 and says why.
- **Filter**: the ordered `feedback_rules` in `filter_rules.json`, worked out the same way: first match wins, one change, replayed from the bag's brews, never stored (`src/engine/brewFeedback.ts`).
  - Grind changes are 5 steps, or 10 when a fast or slow brew misses the total time by more than 45 s (`grind_step_defaults`). Grind changes before temperature.
  - When a change would reach a recipe that already tasted the opposite way for this bag, the app goes halfway instead of bouncing between the two. That holds for grind, temperature, coffee and steep time. Once halfway is too small to taste (`halfway.min_change`), that setting is as good as it gets, and the rule's next step is used.
  - A recipe that has been balanced only changes when two of its last three cups were off the same way. The first odd cup gets "Same grind, brew it once more".
  - If K changed one setting of a balanced recipe and the cup is off, that setting goes back.
  - A ratio change moves the coffee, 0.5 g at a time, and leaves the water, because the Switch 02 holds about 250 g with the valve closed. It stays between 1:14 and 1:18.
  - Some answers are a way to brew instead of a number (`techniques`): wet the coffee evenly, pour more gently, the water first, or a little hot water in the cup.
  - Slow and sour gets hotter water, then a steep that is 30 s longer, before a finer grind that could clog it.
  - Vegetal and stale add a note that no setting fixes them. If nothing can change any more, the app says so and keeps the recipe.
- **Dialed in**: a balanced shot or brew is saved as the bag's dialed recipe, whatever the time. Small misses on the scale stay out of it (2 g of yield and 0.3 g of dose; 0.5 g of coffee and 5 g of water), or they would add up from one cup to the next.

### 6.5 Learning (M5)

Learned values are worked out from the logs each time they're needed, never stored as separate numbers. A re-anchor or gear change therefore resets the learned layer without deleting any logs: it simply marks where counting starts. With a few hundred shots this is instant. The starting values stay in `espresso_rules.json`, so after a reset the app is back to exactly those.

In v1:

- **Anchors.**
  - Espresso: one anchor per feed method, saved with the full `anchor_context`. A balanced straight shot can become the anchor, and a newer one replaces it. A shot more than 5 s outside its usual time window isn't offered, because other coffees would then start from a lucky cup; the app says why and asks at the next one that fits.
  - If the coffee behind an anchor is edited (say, its roast level), the anchor's context follows. If its shot is deleted or no longer balanced, the anchor goes with it. Nothing else removes it.
  - Filter: one anchor per brewer and paper. Another paper starts from the newest anchor of the old one and is marked Uncalibrated until it has its own; going back to the old paper brings its anchor back. Burr work and **Start calibrating again** start filter learning again too, and a new basket or puck screen doesn't. Because the filter formula counts offsets from a medium washed V60 baseline, the app saves the dialed setting with its context and converts it back to that baseline: normalised anchor = dialed setting - 0.1 × that bag's offsets. The `07` filter formula stays unchanged.
- **Per-bag dialed offset.** The dialed setting minus the predicted setting, averaged over the bag's balanced shots and used for the rest of that bag.
- **Grinder sensitivity.** The log-scale model in `sensitivity_model`, fitted per bag, feed method and RPM, shrunk toward the prior.
- **Aging.** The model in `aging_model`, with the learned within-bag slope once a bag has 3+ balanced shots spanning 7+ days. When a dialed recipe is repeated, the grind and dose move by what the beans aged since that shot, and the card says so.
- **Similar-coffee start.** A new bag starts from the dialed offset of the closest past bag (rules in section 9). The same coffee bought again is the closest possible match. For filter, the same coffee starts from its last balanced brew: coffee, water, temperature, grind, steep time and way of brewing.
- **Preferred ratio per roast level.** From balanced shots with drink type Straight, clamped to that roast level's `ratio_range` (section 9).
- **Time window per bag.** The centre moves to the time of the bag's dialed shot, by 5 s at most (`learn_window_centre_from` in the dialed rule, `07` step 4). Until then a bag that is dialed in outside the usual window can still be called slow or fast on the next shot.
- **Taste reliability check.** If the extraction score flips sign after a 1-2 step grind change with nothing else changed, the app suggests redoing exercise B and shows the help table.
- **Every guardrail in `espresso_rules.json`**:
  - chirp point limit, if K enters one
  - at most 6 steps per suggestion
  - dose within the basket rating ±1 g. If the last shot's dose is outside it (K dosed freely, or tested the basket again), only the dose changes and any other change waits for the next taste
  - no learning from the first shot after a gear change (water, basket, burrs, feed method, RPM, flow control, puck screen), nor from the first 2 after a detergent backflush or shower-screen soak
  - no sensitivity update outside 12-60 s
  - repeatability check: two shots pulled the same way more than 4 s apart teach nothing until a repeat agrees with one of them, and the prep checklist is shown. Shots that already asked for the checklist by taste or signs, and shots the other guardrails leave out, aren't compared
  - half weight for the first shot of a session and for milk or iced tastes
  - warm-up warning
- **Sessions.** A session starts at Machine on, or after a gap of more than `session_gap_min` since the last shot (section 9).

Re-anchor prompts:

- Basket change (and re-run the coin test).
- Puck screen added or removed (re-run the coin test).
- Burrs cleaned, reassembled or swapped, or the dial zero reset. This is a hard step, as `12` says.
- Filter paper change (the new paper needs its own filter anchor).

A basket, puck screen, burr or flow-control change resets the learned layer for both feed methods. Settings has **Start calibrating again** for anything else, and a **Did something change?** list to record burr work, a machine clean and new water. Burr work also clears the chirp point, because it was measured from the old zero.

Switching feed method uses that method's anchor, or shows Uncalibrated if there isn't one yet. Old anchors stay in history.

### 6.6 Recipes from elsewhere

Each coffee can have more recipes than the app's own: published ones that come with the app, the one printed on the bag, or one from a website, a video or K's own notes. What comes in as text is read by `src/parser/recipe.ts`.

**The library** (`recipe_library.json`, `src/app/library.ts`) has 48 published recipes from roasters, baristas and World Brewers Cup champions, 22 for espresso and 26 for filter, each with the page it comes from. It works offline and sends nothing.

- **Other ways to brew it** on the Recipes screen shows up to three, each a different way of brewing. What fits best comes first: a recipe for this coffee, then for this roaster, this origin, this roast level, and last one for any coffee.
- **Find a recipe** looks through all of them by barista, roaster, brewer, country or way of brewing, with chips such as Sweeter, Brighter and With milk.
- One tap adds a recipe to the coffee, with Undo. It never changes which recipe is in use: K taps **Use this recipe** for that.
- **Not here?** opens a web search in K's browser with the words filled in, takes any pasted recipe, or writes a question that K can copy to a chat app. The app itself sends nothing.

**What it becomes on K's gear.** `07` ("Recipes from elsewhere") has the rules and `conversion.json` the numbers. In short:

- Espresso: their ratio, temperature and dose are kept as far as the TCA and the basket allow. Their time moves the time window by up to 5 s, and the grind with it. Their grinder setting is never converted, because one click decides a shot.
- Filter: a V60 recipe is brewed on the Switch with its valve open, and a Switch recipe keeps its valve steps. One that is too big for the cone is scaled down. Their grinder setting is looked up on a size chart of 30 grinders. The chart is rough, so the app starts halfway between that and its own setting, and says so.

**The Recipes screen** (from Dial in and from a coffee's page):

- Each recipe is a card: whose it is and what it was made for, their numbers beside K's, and the two grinder scales. Folded below are why K's numbers differ, the steps, and their notes. The link leads to the page.
- **Use this recipe** puts it to use for that coffee, for every bag of it. The app's own recipe is always in the list, so K can go back.
- A recipe can be removed until something was made with it.

**The recipe on the bag.** The form shows what the app reads in **Roaster's recipe**, with a tick **Start from this recipe**. It is on for a new coffee. On a coffee that was saved earlier it is off, so an old note never changes a recipe unasked.

**In use:**

- Dial in, the shot and the brew say whose recipe it was made with. **How this was worked out** lists every number with its source and tag.
- Each recipe has its own log per bag. A new one starts fresh, and going back continues where K was. What a recipe asks of the grind is left out of what the app learns about the bag and the grinder.
- The brew timer shows their steps in their words, with the valve open or closed as the recipe has it.

## 7. Onboarding (M5)

Runs on first launch. Existing data from M2 to M4 is kept; anything already entered is skipped.

1. **Install check.** If not running from the Home Screen, show Add to Home Screen steps and explain why (section 3). A "Continue in Safari anyway" link exists for testing.
2. **Gear.**
   - Confirm the TCA, the Sculptor 064S, and the Switch 02 with Hario V60 tabbed papers.
   - Feed method: slow feed with the motor running is preselected.
   - Espresso RPM: required, 800-1200 range shown, no default (`gear.json` has no sourced one).
   - Puck screen: yes or no.
3. **Basket (required).**
   - Is a size stamped on your basket? If yes, enter it.
   - If not, the coin test guide runs at 16, 17 and 18 g (from `02`): tamp, put a coin of the thickness in `coin_test` on the puck, lock in without brewing, remove, then pick Slight imprint, Deep imprint or No mark.
   - A deep imprint fails. The largest dose that passes is stored as `max_dose_passing_coin_test_g`. If 16 g already fails, the test goes down 1 g at a time.
   - If the basket has both a stamped size and a coin test, the smaller one decides: a puck screen takes up room the stamp doesn't know about, and a test above the stamped size only shows there is room to spare.
4. **Storage temperature (skippable).** Air-conditioned room (`aircon_default`), no air-con (`default_if_unknown`), or type a temperature. Skipping uses `default_if_unknown`.
5. **Taste calibration, exercise B (skippable, about 5 min).**
   - Instructions for the three reference cups from `10`. Number the cups underneath so they can be tasted blind.
   - K labels each one; the app scores the result.
   - Sour and bitter swapped turns on the help table for every taste prompt. Once done, `calibrated_user` is set on new tastes.
   - Can be redone from Settings, which suggests it again after 2 months; Dial in reminds K after 3. Exercises A and C are there too, as guides without a score.
6. **First bag**, then Dial in.
7. **Anchor, later.**
   - The first balanced straight shot for a feed method with no anchor opens a prompt: "Save 1.75 as your grinder anchor?", listing the context it will store. The same happens for the first balanced filter brew.
   - If shots logged before M5 already include a balanced one, onboarding offers it as the anchor.

## 8. Data storage, backup and export

- **IndexedDB stores (Dexie):** `settings`, `roasters`, `beans`, `bags`, `shots`, `brews`, `recommendations`, `anchors`, `events`, `photos`.
  - Each shot and brew links to the recommendation it was pulled from.
  - Events record gear changes, re-anchors and Machine on.
- **Shapes:**
  - Shots follow `ShotLog` in `schemas.json` and brews follow `BrewLog`. Both keep what the app asked for (`plan`) next to what K used.
  - Bean fields follow `BeanProfile`. Typed fields are stored as plain values; pasted fields also keep their confidence and evidence.
  - Recipes from elsewhere are part of the coffee (`recipes`, and `recipe_in_use` for espresso and filter). A shot or brew made with one names it in `recipe_id`.
  - A coffee's photo is in `photos`, under the id of the coffee, as text (a data address of a JPEG), so it goes into the backup as it is. The coffee itself only holds that there is one and which colour it gave (`photo`), so opening the app doesn't load every picture. The photo of its beans is there too, under the same id with `beans` after it, and the coffee holds how light they are and where they lie in the picture (`beans_photo`).
- **Export:** one JSON file, `coffee-backup-YYYY-MM-DD.json`, containing `app_version`, `schema_version`, `knowledge_bank_version`, `exported_at` and every store.
  - The app saves it through the iPhone share sheet (Save to Files, iCloud Drive or AirDrop), falling back to a download.
- **Backup reminder:** a banner on Dial in when the last export is more than 7 days old (in `src/config.ts`), or when nothing has ever been exported and at least one shot exists. One tap exports.
- **Import:**
  1. Pick a file.
  2. Ajv validates it against the export schema (`src/storage/export-schema.json`), which reuses the `schemas.json` definitions.
  3. The app shows counts ("212 shots, 9 bags...") and asks to confirm.
  4. It saves a safety export of the current data first, then replaces everything. An unsaved shot or brew is not in that export, so the app warns about it. It is dropped only after the import has worked.
  5. Older `schema_version` files are migrated on import.
- **Photos are in the backup**, about 130 kB each. Files from before there were photos (`schema_version` 4 and older), and from before photos of the beans (5), are read as ever.
- **When the phone doesn't open the data.** A phone can refuse, or not answer at all. The screens never hear of it, because Dexie's live queries keep this one error to themselves, so K would look at an empty page. `src/app/opens.ts` therefore watches the opening itself. A refusal shows at once, silence after 4 s (`SLOW_OPEN_MS` in `src/config.ts`; opening takes a fraction of a second). If the data comes after all, the app goes on by itself. The message warns against deleting the app, because that deletes the data too (section 3).
- **Privacy:** no analytics and no accounts. Beyond loading the app itself, it goes online only when K takes a first photo (the text reader, from the app's own address).

## 9. Changes to the knowledge bank JSON

`CLAUDE.md` says missing rules go into the JSON with a tag before the app uses them. Each change below lands in the milestone that needs it. "Review" means the three expert reviews after M4 (`docs/review/2026-12-*.md`). None of them changes an existing golden output, except M5's rest warning for frozen bags, and M4's `target_total`. M1 adds one new output, `filter_switch`, to every case.

| Milestone | File | Change | Tag |
|---|---|---|---|
| M1 | `gear.json` | Set `filter_brewer` to the Hario Switch 02 with Hario V60 tabbed paper. Update the gear list in `CLAUDE.md` to match | none (K's gear) |
| M1 | `reference/reference_engine.py`, `tests/golden_cases.json` | Add a `filter_switch` output (Hoffmann Switch) to every case and regenerate the golden cases. Existing outputs must not change | none (generated) |
| M1 | `espresso_rules.json`, `filter_rules.json`, `gear.json` | Numbers the reference engine had hardcoded, now read from the JSON: aging constants, time-window base ratio, yield tolerance ±2 g, water ceiling 100 °C, default anchor context | as the rule they belong to |
| M1 | `reference/reference_engine.py` | Altitude midpoint taken in whole metres, so 1800.5 can't fall between the medium and high bands | heuristic |
| M1 | `reference/reference_engine.py` | Fixes found in review: 0 °C storage counts as a real value; a null `days_room` falls back to `days_off_roast`; the default anchor is always compared with its own context; "1 day" wording; a zero grind offset is never written as -0.0 | none (fixes) |
| M1 | `reference/reference_engine.py` | Stops with an error on a rule condition it doesn't know, as the app's engine does, and reads the anchor context's tag from the JSON | none (fixes) |
| M2 | `bean_glossary.json` | `manual_entry.roast_confidence`: printed 0.9, guessing 0.5 | heuristic |
| M2 | `bean_glossary.json` | `origin_species_hint`: "Vietnam (robusta)" pre-ticks robusta | heuristic |
| M2 | `bean_glossary.json` | `field_labels.tasting_notes`: "tasting notes", "notes", "flavour notes", "flavor notes", "cup notes" | heuristic |
| M2 | `bean_glossary.json` | `field_labels.best_before`, `field_labels_tags`, `paste_confidence`, and matching rules the parser needed: `not_origin_after`, `not_roast_after`, `bag_weight_min_g`, `no_context_needed` | heuristic |
| M2 | `espresso_rules.json` | Values `07` states in words, as numbers the engine can read: `first_drip_default_s`, `chirp_margin`, `preset_4_rule`, `low_confidence`, and tags for the grind cap and feedback rules | as the rule they belong to |
| M2 | `espresso_rules.json` | Feedback fixes from the review: one side running faster counts as channeling; drying and salty point the way `10` says; a `drying` rule for shots in time; an early first drip only counts until the checklist has been shown for it | heuristic |
| M2 | `espresso_rules.json` | `time_window_model.min_width_s` 4. Above about 54 g out of 18 g, the 36 s cap turned the window inside out | heuristic |
| M2 | `schemas.json` | `Recommendation` lists its required fields; `ShotLog` gains `plan` and `recommendation_id`, and `taste` may be null (choked) | none (shape) |
| M2 | `espresso_rules.json` | `session_gap_min`: starting value 60 | heuristic |
| M2 | `espresso_rules.json` | `drink_presets.light_roast_in_milk`: ratio range 2.0-2.3, hot flush level, florals warning (from `11`) | heuristic |
| After M3 | `bean_glossary.json` | `varieties`: the list to pick from, other spellings, words that need a label, and the common ones per origin. No recipe number depends on them | heuristic |
| M4 | `filter_rules.json` | `hoffmann_switch.drawdown_s` 60-120 and `target_total` 3:15-4:15, added to the valve opening at 2:15. Six golden cases gain the total time | sourced (Square Mile, Seattle Coffee Gear), derived |
| M4 | `filter_rules.json` | Explicit `order` for `feedback_rules`. In the old listed order past_peak could never fire, because drying caught it first | heuristic |
| M4 | `filter_rules.json` | New rules: `dialed` (before the stall rules, so a balanced cup is never "fixed"), `stalled`, `bitter` (at any speed) and `strong_clean` | as noted on each rule |
| M4 | `filter_rules.json` | What a rule's answer means in numbers: `techniques`, `ratio_change`, `grind_step_defaults.halfway`, `drawdown_from_time`, `learning` | as noted on each |
| M4 | `filter_rules.json` | `hoffmann_switch`: `prepare`, and `at_s`, `say` and `valve` on each step, for the timer | consensus (prepare), as the recipe (steps) |
| M4 | `schemas.json` | `BrewLog` gains `plan`, `bag_id`, `recommendation_id`, `timestamp` and the state of the beans (age, frozen, storage temperature), as shots already have | none (shape) |
| Review | `filter_rules.json`, `tasting.json` | Rules explain every step (`explain_next`), and new ones for slow and sour, harsh, salty, and bitter and weak. `flag_notes` for vegetal and stale | as noted on each rule |
| Review | `filter_rules.json` | Memory for what was tried: `halfway` for every setting, `repeat_before_change`, `back_to_balanced`, `small_miss` | heuristic |
| Review | `filter_rules.json`, `schemas.json` | A longer steep (`steep_change`, `with_valve`) and water first as part of the recipe: `BrewPlan` gains optional `steep_s` and `technique` | sourced direction (Hario UK, Square Mile), heuristic limits |
| Review | `filter_rules.json` | `learning.same_coffee` and `learning.other_paper`: better starting points | heuristic |
| Review | `filter_rules.json` | `prepare.check` and the `check` of a technique's timer: the last look before the clock starts, in one line | as the text they shorten |
| Review | `espresso_rules.json` | New rules `far_too_fast` and `far_too_slow`, and up to 6 steps per suggestion (was 4). `choked` gives 6 (was 5). The uneven-puck rule has a next step and leaves fast shots to the grinder | heuristic |
| Review | `espresso_rules.json` | `temperature_step` replaces `temperature_step_order`, whose order had steps that went the wrong way by the file's own numbers | heuristic; preset change sourced |
| Review | `espresso_rules.json` | `learning.window_centre.max_shift_s` 5, `stop_early_g` 2, `drink_presets.dark_roast_in_drinks` | heuristic, sourced (Whole Latte Love), heuristic |
| M5 | `espresso_rules.json` | `learning.similar_coffee`: must match roast level, process, decaf, bean state and species group (arabica only, or includes robusta, liberica or excelsa). Ranked by same coffee, then same roaster, then same altitude band, then most recent. Use the match's dialed offset | heuristic |
| M5 | `espresso_rules.json` | `learning.preferred_ratio`: mean ratio of the last 10 balanced shots with drink type Straight for that roast level, used once there are at least 3, clamped to `ratio_range` | heuristic |
| M5 | `espresso_rules.json` | `learning.re_anchor_on`, `dialed_offset`, `window_centre`: what resets learning, and how the offset and time window are averaged | heuristic |
| M5 | `espresso_rules.json` | Values `07` states in words, as numbers the engine can read: `sensitivity_model.shrink_n`, `aging_model.learned_min_shots` and `learned_min_span_days`, `guardrails.repeatability_max_gap_s` | as the rule they belong to |
| M5 | `espresso_rules.json` | New limits the fits needed: `sensitivity_model.pair_min_steps` and `b_limits_per_step` (an odd pair of shots can't give a useless slope), and `same_inputs` (how close two shots must be to count as the same recipe) | heuristic |
| M5 | `espresso_rules.json`, `reference/reference_engine.py`, `tests/golden_cases.json` | `min_rest_days.frozen_days_note`: days in the freezer don't count as rest (K's decision). This is the one existing golden output that changes: the frozen Kenya case gains its rest warning | sourced (frozen beans age very slowly, `04`) |
| M5 | `espresso_rules.json` | `anchor_context.fields`: `frozen` and `roast_confidence`, the names both engines read | heuristic |
| M5 | `gear.json` | `coin_test`: doses [16, 17, 18] g and a coin of about 2 mm (from `02` and `06`). `storage.valid_range_c` catches typing mistakes | sourced (coin), heuristic (doses, range) |
| M5 | `tests/golden_cases.json` | New `espresso_calibrated` output for every case: the same bean with a calibrated anchor. Existing outputs don't change. The learning fits are covered by unit tests | none (generated) |
| Photos and recipes | new `data/conversion.json` | How a recipe for other gear is carried over: 30 grinders on one size chart, grind words, kinds of brewers, limits, and what counts as a number of a recipe | sourced (Honest Coffee Guide) for the grinders, heuristic for the rest |
| Photos and recipes | `bean_glossary.json` | For photos: labels for roaster, coffee, origin, region, producer and intended use; `names`, `origin_also_written`, `origin_regions`, `no_value`, `roast_alone`, and `paste_confidence` for what stands alone, isn't sure or has to be checked. More Japanese and Chinese words for process and roast. `recipe_labels` for a printed recipe | heuristic |
| Photos and recipes | `filter_rules.json` | `hoffmann_1cup_v60`: times and words for each step, for the timer. The technique "water first" needs a closed valve | as the recipe |
| Photos and recipes | `gear.json` | The brewer's name, for the question to a chat app | none (K's gear) |
| Photos and recipes | `reference/reference_engine.py`, `tests/golden_cases.json` | New `conversions`: 8 grinder settings, and for two beans two espresso recipes and a filter recipe from elsewhere. Existing outputs don't change | none (generated) |
| Beans and Dial in | `espresso_rules.json` | `peak_days`: the first and last of the best days for espresso, per roast level. Only shown, as how fresh a coffee is. No recipe uses it, so no golden output changes | consensus (`04`), heuristic for medium-light and medium-dark |
| M5 | new `data/tasting.json` | Taste scale labels, flags, help table, reference cup recipes (exercise B), the A and C guides, and the taste reliability check from `10` | as in `10` |
| Library | `recipe_library.json`, `schemas.json` | New: 48 published recipes with their page, their steps, and what coffee each suits. No numbers of the app's own change | sourced (numbers), heuristic (what they suit) |
| Upkeep and recap | new `data/maintenance.json` | The jobs from chapter `12`: how often, how, why, and what each does to learning. The numbers for this that were in `gear.json` moved here | as noted on each job |
| Upkeep and recap | `espresso_rules.json` | `supply` (how long the beans last) and `insights` (how much has to be in the log before the app says something about it). Only shown: no recipe uses them, so no golden output changes | heuristic |
| Upkeep and recap | `gear.json` | `machine.pump_sound`: how often the pump strikes in a second | sourced |

Every combination of drawdown and taste now has a filter rule. The two gaps noted earlier (bitter without a slow drawdown, balanced but too strong) were closed in M4.

## 10. Milestones

Each milestone is one branch and one PR. K reviews and merges it on GitHub, then the next one starts in a new session. Each PR description explains non-obvious choices in a few lines (`CLAUDE.md`).

### M1. Engine

- Scaffold Vite, React, TypeScript and Vitest. Add the GitHub Actions workflow that runs tests on every PR.
- `src/engine/`: resolve inputs, `features`, anchor context, aging, dose, time window, TCA preset and flush level, rest warning, espresso recipe (classic only), filter recipe (V60 1-cup, iced V60, Hoffmann Switch).
- Make the M1 JSON changes from section 9.
- Tests:
  - every golden case, including the new `filter_switch` outputs
  - every recommendation validates against the `Recommendation` schema
  - one test per modifier
- Fill in the Commands section of `CLAUDE.md`.
- Done when: `npm test` passes, with the output shown in the PR.
- Prompt: "Build M1 from SPEC.md."

### Status

- **M1** is done.
- **M2 was built with all of M3 and the filter recipe card from M4**, at K's request.
- **M5 is done.** It was built before the rest of M4; `docs/PROMPTS.md` calls it milestone 3. Its filter anchor came with M4.
- **M4 is done**: brew timer, brew form, filter feedback, brews in History, and an anchor for each paper. With it, every milestone of v1 is built.
- **Then three reviews** went over the whole app: an espresso expert, a filter expert and a UI/UX expert. Their reports are `docs/review/2026-12-filter.md`, `docs/review/2026-12-espresso.md` and `docs/review/2026-12-uiux.md`. What was changed, what was left out and why is in `docs/superpowers/plans/2026-12-23-expert-review-fixes.md`.
- **Then a picture for every coffee and motion in the whole app** (sections 4.6 and 4.7).
- **Photos and recipes**: a photo fills in the bag, and recipes from elsewhere are carried over to K's gear (sections 5.3 and 6.6). The options that were tried and what was measured are in `docs/superpowers/specs/2026-12-23-photo-and-recipes-design.md`.
- **Beans and Dial in**: a collection of coffees with K's own photos and the shots that belong to each, how fresh they are, a map of the shots, and "Use again" (sections 4.7, 4.9 and 6.1). The tab Today became Dial in, and Bags became Beans. The milestones below still use the old names. Design, review and scores: `docs/superpowers/specs/2026-12-28-beans-and-dial-in-design.md`.
- **A library of recipes, and the camera one tap away**: 48 published recipes in the app take the place of the search with Claude. A new bag starts with its photo, and where the bag gives no roast level, a photo of the loose beans says about how dark they are (sections 4.7, 5.3 and 6.6). The three apps this came from, and what else was planned: `docs/superpowers/specs/2026-12-28-library-upkeep-and-recap-design.md`.
- **Upkeep, a look back, and ahead**: the second half of that plan. The best functions of the three apps that this one missed (upkeep, two shots side by side, sharing, the month as a picture), and some that none of them has: what if, what's left, where they grew, what the log says, and a timer that hears the pump (sections 4.4, 4.9 to 4.13 and 6.1).
- **Motion on every screen**: section 4.6 as it is now. Design: `docs/superpowers/specs/2026-12-29-motion-everywhere-design.md`.
- **Espresso and gold**: new colours, light by default, a brown and gold main button, and a quieter dark look (section 4.8). The set-up for Claude is gone from Settings, because the phone reads the labels itself (section 5.3).

### M2. Bean entry, paste box, roasters, storage

- Dexie database and stores. Bags, Add or edit bag, and Bag details screens.
- Required-field rules, origin-to-altitude fill, I'm guessing box.
- Paste parser module. Roasters and past coffees.
- Settings with export, import and the backup reminder.
- PWA manifest, service worker, install check, and GitHub Pages deploy.
- Tests:
  - the parser against every row of the false-match table in `08`
  - date rules, including Buddhist Era, Minguo and ambiguous dates
  - feet to metres
  - storage round trip (export then import gives identical data)
- Done when: tests pass, the deployed URL loads on the iPhone, and screenshots of each screen at an iPhone viewport are in the PR.
- Prompt: "Build M2 from SPEC.md."

Carried over from the M1 reviews (all done):

- Tighten the `Recommendation` schema in `schemas.json` before the export format uses it. An empty object passes today. Add a `required` list and the fields it doesn't know yet: `uncalibrated` (per recipe), `ratio`, `flush_level`, `flush_instruction`, `dose_note`, `grind_offset_steps`, `effective_age_days`, `rest_warning` (the copy inside `espresso`), `ice_g`, and `recipe` and `tag_detail` in the trace.
- Work out `days_off_roast` from the same `now` that is passed to `recommend()`, in local time, as a whole number.
- On import, check that a basket size is above 0, that an empty number is stored as null and not 0, and that `filter_recipe_id` is a known recipe. An unknown one makes `recommend()` throw, which loses the espresso recipe too.

### M3. Espresso: recipe, timer, shot log, feedback

- Today screen with bag switching, the espresso recipe card, banners, rule trace sheet.
- Machine on and warm-up, idle-based flush instruction, drink picker with milk and iced presets.
- Shot timer with wake lock, shot form, ordered espresso feedback with `next_if_still` steps, temperature state stepping, prep checklist, Dialed in.
- History. Gear fields in Settings (basket size, feed method, RPM, puck screen).
- Tests:
  - one per espresso feedback rule, including step sequences and the preset 4 condition
  - time window from actual yield
  - flush by idle time
- Done when: tests pass and screenshots of each screen are in the PR.
- Prompt: "Build M3 from SPEC.md."

Carried over from the M1 reviews (all done):

- **Rule trace.** Overlap damping, the time window, TCA mapping, dose limits, yield tolerance and grind cap change the recipe but aren't in `rule_trace` yet, and `grind_offset_cap_steps` has no tag. Add them, plus the effect of each rule, in the reference engine and the TypeScript engine together.
- **Recipe card.** `recommend()` doesn't return the espresso RPM, feed method, `if_fast`, `if_slow` or the anchor in use yet.
- **Banners.** Each card reads its own recipe's `uncalibrated` flag; the top-level one is true when either anchor is missing. `07` shows the low-confidence note below 0.5, but a guessed roast is stored as exactly 0.5, so use "at or below" and keep the cutoff in the JSON.
- **Basket size.** Above 0, entered to 0.1 g; an empty field means unknown (null), not 0. Show the dose to one decimal.
- **Flush wording.** The `hot` level means no extra flushing, so "hot flush" can be misread. Show the instruction, and reword "then 0 s more".
- **Screens.** Call `recommend()` inside a component, not once when the file loads, so the bag's age stays current. Keep number ranges such as "29.5-34.5 s" on one line.
- **Rest warning for frozen bags.** K decided on 22 December 2026 that days in the freezer don't count as rest. The warning compares `min_rest_days` with `days_room`, and says "not counting the freezer" when that makes a difference. The frozen Kenya golden case now carries the warning (12 of its 30 days were at room temperature, and a very light roast needs 14).

### M4. Filter: Switch recipe, brew log, feedback

- Filter mode on Today, the Switch recipe card, a brew timer with the recipe steps, the brew form, filter feedback with the rules in section 9, and the filter anchor (section 6.5).
- Tests: at least one per filter rule, including the no-match case, and every combination of drawdown and taste.
- Done when: tests pass and screenshots are in the PR.
- Prompt: "Build M4 from SPEC.md."

Carried over from the M1 reviews (done in M2):

- The 88 °C floor raises the water temperature for some dark, medium-dark, decaf and experimental coffees without a trace entry (a dark washed decaf goes from 86 to 88 °C). Add the entry before the filter card shows its trace.

### M5. Onboarding and learning

- Onboarding (section 7) and anchor confirm prompts.
- Re-anchor events.
- All learning in section 6.5, every guardrail, similar-coffee start, preferred ratio, roast corrections, taste reliability check.
- Tests: one per learning rule and guardrail, plus re-anchor resetting learning without deleting logs.
- Done when: tests pass and screenshots are in the PR.
- This is the largest milestone. If the PR gets hard to review, split it into M5a (onboarding and anchors) and M5b (learning and guardrails).
- Prompt: "Build M5 from SPEC.md."

Carried over from the M1 reviews (all done):

- Add `tasting.json` to the list of data files in the tag test in `recommend.test.ts`.
- `anchor_context.fields` in `espresso_rules.json` lists `bean_state` and leaves out `roast_confidence`, but the engines read `frozen` and `roast_confidence`. Correct the list before anchors are saved.
- Before the preferred ratio uses `ratio_range`, add a test that both ends of every range in the rule files are numbers. A number typed as text there passes every check today.

Before merging each milestone, run prompt 6 in `docs/PROMPTS.md` (the review). Prompts 2-5 there predate this spec; for v1, use the prompts above.

## 11. Out of scope for v1

- **Photos.** More than one photo of a bag, or of its beans.
- **Collections.** Folders to fill by hand, and a wish list. The chips in Beans fill themselves.
- **Other amounts.** A recipe for a smaller or larger cup. With its valve closed the Switch 02 holds 250 g, which is what the app's own recipe uses, and for less the knowledge bank has no rule yet for grind, steep and time. Espresso follows the basket.
- **Outside the app.** Widgets, a watch app: a web app can't have them on an iPhone.
- **Recipe modes.** Fast-flow mode and allongé.
- **Instruments.** Refractometer TDS and extraction yield, and logging a group thermometer reading.
- **Taste exercises.** Scoring exercises A (three-shot ladder) and C (strength ladder). They are written guides in Settings.
- **Learning.** Modifier re-weighting (ridge regression after 8+ bags), and burr seasoning tracking (`kg_through_burrs` prompts).
- **Other filter recipes of the app's own.** Kasuya Switch hybrid, V60 recipes in the app UI, iced flash brew, AeroPress, cold brew, batch brewer. The engine still computes V60 1-cup and iced V60 so the golden cases pass. A recipe from elsewhere can be for a V60 or a Switch; from another brewer only its ratio and temperature are used (section 6.6).
- **Other gear.** A flow-control paddle (fixed at none), water profiles other than Singapore tap, carbon-filtered.
- **Bean details.** Blend component percentages, and pre-ground, capsule or instant coffee.
- **Recipes from elsewhere for milk drinks and iced filter.**
- **Sync and devices.** Accounts, cloud sync, merge-on-import, use on more than one device.
- **Notifications and other formats.** Push notifications (the backup reminder is an in-app banner), CSV export, shot photos, languages other than English, Android testing.

Before another filter recipe or fast-flow mode is offered, fix what the M1 reviews found:

- The recipe-to-brewer mapping sits in both engines' code. Move it into `filter_rules.json`.
- Batch brewer misses its +10 steps, and cold brew needs its own 14-16 dial range. Both also have no fixed dose or water, which the `Recommendation` schema rejects.
- Recipes with their own water temperature, such as `rao_v60` and `kasuya_4_6`, currently get the roast-based one. That is deliberate only for the Hoffmann Switch (section 6.2).
- In fast-flow mode the trace lists rules whose grind effect isn't used.
- For a roast fast-flow isn't defined for, the app's engine refuses, but the Python reference engine still mixes the two sets of numbers.
- A missing recipe `id`, or an amount or range end typed as text, can pass every check in the recipes and modes v1 doesn't use. Add a test for them in `rules.test.ts`.

## 12. Testing and definition of done

For every milestone (from `CLAUDE.md`):

- `npm test` passes, including every case in `docs/knowledge-bank/tests/golden_cases.json`.
- `npm run build` succeeds, and the PR shows the commands run and their output.
- Screenshots at an iPhone-sized viewport (Playwright, Chromium) for each new or changed screen.
- If a JSON rule file changed, the golden cases still pass, or they were regenerated from `reference_engine.py` and the PR says why.
- Search the code: no coffee numbers outside `docs/knowledge-bank/data/*.json` and learned data.
- No en dash characters in UI text.

## 13. Risks and known gaps

- Most engine numbers are `[heuristic]` starting values. The rule trace and banners make this visible, and learning replaces them with K's own data.
- Safari can still lose data in the cases in section 3; the backup reminder is the mitigation.
- Chromium screenshots can differ from Safari. K's on-phone check after each deploy is the real test.
- The TCA flush magnitudes are unverified on this machine (`06`). Learning by taste corrects for them.
- There is no sourced espresso RPM default; K's own RPM is recorded with every shot and anchor.
- The Switch's total time (3:15-4:15) is the recipe's 2:15 plus the 1-2 minutes that brew guides give for the drawdown. Some people see 30-60 s, so a quick brew that tastes balanced counts as dialed in.
- Photo reading was measured on 16 photos of 8 made-up bags, in Chromium. Real bags, and an iPhone's memory, are K's first tries. When it doesn't work, there is the text that the phone itself can copy.
- The ear for the pump was built from what is known about the sound of vibratory pumps. No recording of a real one could be opened from here, and no iPhone was at hand. K's first shots will show whether it works.
- Finding beans and paper was tried on real photos, but none came with a known roast level. So where one level ends and the next begins is a starting value from published colour measurements. K's own printed bags will show whether it fits.
- A filter grind from another grinder is an estimate, about 2 numbers either way, so it counts for half until K has brewed it.
- The recipes in the library were read through a search engine, because the pages couldn't be opened from here. Each has a link to its page, and what was unclear is under its `tag`.
- The drawdown answer is filled in from the total time, so tapping **Drained** late makes a normal brew look slow. K can change the answer.
