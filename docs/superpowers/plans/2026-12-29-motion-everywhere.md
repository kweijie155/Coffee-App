# Motion everywhere: the plan

> Carried out in this session, one task after another. Steps use checkboxes.

**Goal:** everything in the app that can move does, like the thing it shows, and it still looks good and never gets in the way.

**Design:** `docs/superpowers/specs/2026-12-29-motion-everywhere-design.md`

**How:** no library. Sums are pure functions in `src/app/` with tests written first. What flies is a small element that the browser's own animation moves along a path worked out before (`Element.animate`), so it stays smooth while React builds the next screen. The rest is CSS in `src/motion.css` and the new `src/acts.css`.

**After each task:** types, all tests, film strips of the movement (light and dark), `calm()` and the Reduce Motion rule respected, new class names checked against all style files, commit and push.

---

## Task 1: Building blocks

**Files:** create `src/app/grains.ts`, `src/app/grains.test.ts`, `src/ui/scatter.ts`, `src/app/digits.ts`, `src/app/digits.test.ts`, `src/ui/Rolling.tsx`; change `src/styles.css` (springs), `src/motion.css`, `src/config.ts`.

- [x] Tests for `flight()`: starts where it is thrown, ends lower than it began, a heavier thing goes further than a light one with the same throw, a bean on a floor bounces lower each time, the same seed gives the same path.
- [x] `flight()` and `handful()` (many with a spread, from a seeded random).
- [x] Tests for `rolled()`: `1.70` to `1.65` rolls the last two digits downwards; `9.8 g` to `10.2 g` lines up at the point; the same text rolls nothing; a range that gets longer changes as a whole.
- [x] `rolled()`, then `<Rolling>`: the text is right at once, a copy over it rolls, and it can start from what K saw last.
- [x] `scatter()`: one layer over the app, no taps, gone when empty, nothing with Reduce Motion, never more than 60 at a time.
- [x] Three springs as `linear()` curves, worked out from the damping: `--spring-soft`, `--spring`, `--spring-loose`.

## Task 2: Dial in

**Files:** `src/ui/DialRing.tsx`, `src/ui/GrindDial.tsx`, `src/ui/bits.tsx` (`Stat`), `src/ui/DrinkPicture.tsx`, `src/ui/NextSettings.tsx`, `src/screens/DialIn.tsx`, `src/motion.css`.

- [x] Test for `grit()`: how large and how many the grounds are for a setting, from the finest to the coarsest of the dial, without a jump.
- [x] Grounds fall from the pointer at each notch, the pointer flicks against the way it turns.
- [x] The digits roll when the app changes the number: another coffee, another drink, the next shot. Not under K's thumb.
- [x] Another drink: the glass slides in along the counter, and what is in it sloshes.
- [x] Page of a shot: the number rolls from the old setting to the new one while the ring turns.

## Task 3: Everywhere

**Files:** create `src/ui/acts.ts`, `src/acts.css`, `src/ui/opening.ts`; change `index.html`, `src/main.tsx`, `src/App.tsx`, `src/ui/Icon.tsx`, `src/ui/Sheet.tsx`, `src/ui/bits.tsx`, `src/motion.css`.

- [x] The opening: the icon's bean waits, cracks, and the first screen is behind it. Gone by itself if the app can't start.
- [x] Each icon does what it stands for, when its button is pressed or its part of the page comes into view. A test that every icon has an act.
- [x] The pill of the tabs stretches, its leading edge first. The same for the frame of a choice.
- [x] What is in a panel follows it a little late. Ticks and choices spring. Missing answers shake.
- [x] Pressed: the shadow of a raised button closes under it.

## Task 4: Shot timer

**Files:** `src/screens/Timer.tsx`, `src/styles.css`, `src/motion.css`.

- [x] First drops, then the stream, with splashes where it lands. It gets thinner and lighter as the shot runs.
- [x] Crema along the surface.
- [x] The colour floods out from the time when the window opens and when it closes. The time can be read at every moment.
- [x] Stopped in the window: beans fly over the change of screen.

## Task 5: The taste cup

**Files:** create `src/ui/TasteCup.tsx`, `src/app/tasteLook.ts`, `src/app/tasteLook.test.ts`; change `src/ui/TasteQuestions.tsx`, `src/ui/TasteScale.tsx`, `src/pictures.css`, `src/motion.css`.

- [x] Test for `tasteLook()`: what lies in the cup and how dark it is, for each answer of both scales and for none.
- [x] The cup beside the heading. What K picks jumps from its button into the cup, and the surface ripples and changes.
- [x] The same for a brew.

## Task 6: Beans and the page of a coffee

**Files:** `src/screens/Beans.tsx`, `src/ui/BagCard.tsx`, `src/ui/Jar.tsx`, `src/ui/WhatsLeft.tsx`, `src/ui/Freshness.tsx`, `src/ui/Flavours.tsx`, `src/ui/Ticket.tsx`, `src/screens/Coffee.tsx`, `src/beans.css`, `src/motion.css`.

- [x] Light runs over the foil while K scrolls, and the picture in the window moves a little behind it (`animation-timeline`, only where the browser has it).
- [x] The rings of cups fill and stickers are pressed on when K sees them. The shelf sways while it is scrolled past.
- [x] The heart throws beans in the roast of the coffee.
- [x] The hill of the days is drawn, then the bean rolls over it. Flavours pop up one by one.
- [x] Beans pour into the jar when K sees it, and a tap shakes it.
- [x] A ticket that is used is torn off.

## Task 7: History, the month, the page of a shot

**Files:** `src/ui/MonthCard.tsx`, `src/ui/LastDays.tsx`, `src/screens/Month.tsx`, `src/ui/Poster.tsx`, `src/ui/Compare.tsx`, `src/ui/Findings.tsx`, `src/ui/LogList.tsx`, `src/screens/ShotDetails.tsx`, `src/screens/BrewDetails.tsx`, `src/month.css`, `src/motion.css`.

- [x] Beans fall into the small calendar. In the month they fall into their days, one after another, and the sums count along.
- [x] The next month: the page is turned like a calendar's.
- [x] A shot that was just saved is printed like a receipt.
- [x] Findings draw themselves when K sees them. The comparison slides apart.

## Task 8: Where they grew

**Files:** `src/app/places.ts`, `src/app/places.test.ts`, `src/ui/WorldMap.tsx`, `src/screens/Places.tsx`, `src/places.css`, `src/motion.css`.

- [x] Tests for the way home: where Singapore is on the map, how long each way is, the curve goes up and stays on the map, the nearest place lights up first; the pin hides no number and no name.
- [x] On the card a ring of light runs out from Singapore, and each place lights up when it gets there. The card's map becomes the one on its page, and there a bean travels home from each place.
- [x] A part of the world close up: its places come out one by one, and the chosen one is pinned.

## Task 9: Upkeep, recipes, settings, set-up

**Files:** `src/screens/Upkeep.tsx`, `src/screens/Reminders.tsx` (new), `src/ui/JobPicture.tsx`, `src/ui/Sum.tsx` (new), `src/ui/LibraryRows.tsx`, `src/ui/bits.tsx`, `src/upkeep.css`, `src/motion.css`.

- [x] The rings fill up to where they are when the page opens.
- [x] Done: a brush goes over the drawing, crumbs fly, the ring runs back, the tick is written.
- [x] The rows of Settings and the facts of each page wake up one after another.

## Task 10: Brew timer

**Files:** `src/screens/BrewTimer.tsx`, `src/ui/SwitchDrawing.tsx`, `src/ui/PourPicture.tsx`, `src/pictures.css`, `src/motion.css`.

- [x] Water runs from the kettle in circles while K pours, with ripples where it lands.
- [x] The bloom: the bed of coffee rises and bubbles. Drops at the end of the drain.
- [x] Drained: beans fly when the time was right.

## Task 11: Still life

**Files:** create `src/app/life.ts`, `src/app/life.test.ts`, `src/ui/life.ts`; change `src/main.tsx`, `src/motion.css`.

- [x] Tests for `nextTurn()`: never the same picture twice in a row when there is another one, never within a moment of a touch, none after a minute of rest or in the background.
- [x] One picture at a time: foil glints, steam rises, beans settle, a leaf sways, a needle twitches.

## Task 12: Checks

- [x] Frame times with the processor four times slower, the old app and the new one, for each change of screen.
- [x] Reduce Motion: nothing travels. A tap in the middle of each movement works.
- [x] Accessibility, contrast, size of what can be tapped, 320 px, text at 200%, dark mode, offline, update from the live version.
- [x] Review with impeccable: motion that hinders comes out again.

## Task 13: Show K

- [x] `SPEC.md` 4.6 and `README.md` say how it moves now.
- [x] A film from the app's real screens, made with HyperFrames, and pictures.
- [x] Tell K what changed and ask before anything goes live. K agreed on 2026-12-29.
