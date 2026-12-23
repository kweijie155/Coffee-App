# Bean pictures and motion: design

K's request: icons beside the beans, better animations, and "packed with animation / design, the current app is too boring". K asked for this part to go live without another approval, so this document records the choices instead of asking about them.

## 1. What is wrong today

I looked at every screen with seven made-up coffees in it, and read all the motion code.

- Every screen is text on white cards. The only drawing in the app is the bean on "Dialed in".
- Seven coffees look the same. K has to read each row to find one.
- The line under the coffee on Today cuts the roaster off ("Paper Boat Roa...").

Motion, checked with the emil-design guides (`improve-animations`, `find-animation-opportunities`):

| # | Where | Today | What is wrong | Fix |
|---|---|---|---|---|
| 1 | `Sheet` | Slides in over 380 ms, is gone at once when closed | An exit should take the same way back, only quicker | Slides down over 240 ms, and follows a swipe |
| 2 | `details` | Contents fade in, close snaps | Everything below jumps | The height opens and closes, 220 and 180 ms |
| 3 | `.undo` | Slides in, then is gone | Same as 1 | Leaves downwards, 180 ms |
| 4 | Tabs | A fade of 160 ms, always the same | No sense of left and right, though the tabs are in a row | Slides to the side of the tab, and a green pill slides under the icon |
| 5 | Every screen | The old screen is gone in one frame | Only half of the change is shown | The old screen leaves while the new one arrives |
| 6 | Bags to a bag | Nothing links the row to the page | The coffee K tapped is lost for a moment | Its picture flies from the row to the page |
| 7 | Today: another bag, Espresso or Filter | All the text is swapped in one frame | It is easy to miss that the numbers changed | The card comes in from the side of the choice |
| 8 | Machine on | Only a colour | It is a live state for 30 minutes | A bar that fills while it warms up, and steam |
| 9 | Pull shot | The timer comes up from below | The button K tapped has nothing to do with it | The button grows into the lever button |
| 10 | Timers | No start and no finish | The two moments that matter are flat | A ripple at the start, a wave in the coffee, the screen drains away at the end |
| 11 | `BeanMark` | Joins again each time the page is opened from History | A celebration that repeats is noise | Joins only right after saving, then with a small burst |
| 12 | Trail | Drawn at once | It shows a path, so it can be walked | Draws itself from the oldest to the newest |

## 2. Three ways to do it

- **A. Own drawings in SVG, motion in CSS, and small helpers with the browser's own animation functions.** Nothing to install, works offline, and follows the rule in SPEC 4.6: no animation library. More drawing by hand.
- B. The Motion library: springs and shared elements are ready-made, but it adds about 40 kB to load, and the app would have two ways of moving things.
- C. Animated illustrations (Lottie or Rive): rich, but each needs a designer's file, a player to load, and its own dark version.

**Chosen: A.** The app's own bean is already the icon on the Home Screen, so the pictures can all be built from it.

## 3. The idea

**Everything looks and moves like coffee.** Beans roll. Water and coffee pour, wave and settle. Steam rises. The dial clicks. Each coffee has a face of its own.

### 3.1 A picture for every coffee

A rounded tile with a bean on it. It is worked out from what K already entered, so old bags get one too:

| What K entered | What the picture shows |
|---|---|
| Roast level | The colour of the bean, six steps from sand to nearly black. The darker, the more it shines, as oily beans do |
| Process: washed | Pale blue, with waves and drops |
| Process: natural | Pink, with the bean still inside a red coffee cherry |
| Process: honey | Amber, with honey dripping over the bean |
| Process: experimental | Violet, with bubbles |
| Process: wet-hulled | Green, with leaves |
| Species: robusta, liberica or excelsa without arabica | A rounder bean with a straight seam |
| Decaf | A small moon |
| In the freezer | Frost, and a snowflake |
| Finished | Faded |

Each coffee's bean lies a little differently, worked out from its id, so two alike can still be told apart.

It stands beside the coffee on Today, Bags, the bag page, History, the shot and brew forms, the pages after them, and "Their coffees". The words stay: the picture is hidden from VoiceOver and nothing is said by colour alone.

### 3.2 Smaller pictures

- **Flavours:** tasting notes become chips with a small drawing: berry, citrus, flower, stone fruit, tropical, apple, grape, chocolate, nut, caramel, spice, tea, wood. A note the app doesn't know is a chip without a drawing.
- **Line icons** beside the facts of a bag, the four numbers of a recipe, and the sections in Settings. One set: 24 by 24, line 1.8, with a soft fill.
- **Adding a bag:** the roast level is picked from six beans and the process from five tiles, and the picture of the coffee builds itself while K fills in the form. Real radio inputs underneath, so VoiceOver, the error marks and "From label" work as before.
- **Drink:** a small glass beside the drink, with its layers of coffee, milk, foam, water and ice.
- **What to change next:** a basket, a cup or a thermometer beside the new number, going from the old level to the new one. For the grind the ring already does this.
- **Empty screens, setup and the taste check** get a drawing each.

### 3.3 Colour and type

- The top of Today and of a bag's page takes a soft wash of the coffee's colour. It fades out before the card, and changes with the bag.
- Headings and coffee names use Barlow Semi Condensed, the font the numbers already have. It is loaded already, and a long name fits better.
- The rest of the look stays: the green, the cards, the dial.

## 4. Motion

### 4.1 Tokens

They extend the two curves in `styles.css`.

| Token | Value | For |
|---|---|---|
| `--ease` (exists) | `cubic-bezier(0.16, 1, 0.3, 1)` | Things that arrive |
| `--by-hand` (exists) | `cubic-bezier(0.5, 0, 0.1, 1)` | Things that turn or roll |
| `--glide` | `cubic-bezier(0.32, 0.72, 0, 1)` | Sheets, and a whole screen going away |
| `--spring` | `linear(...)`, one small overshoot | Small things that pop: beads, chips, icons |

### 4.2 Going from one screen to another

`src/ui/ScreenChange.tsx`, in three steps. Before React changes the page it keeps a copy of what is on the screen, and where the coffee pictures are. The copy leaves while the new screen arrives. A coffee that is on both screens flies from one place to the other.

| Element | Role | Starts | Lasts | Motion |
|---|---|---|---|---|
| Coffee picture on both screens | Lead | 0 ms | 380 ms | From its old place and size to the new one |
| New screen | Support | 0 ms | 300 ms | Fades in, 32 px from the side it belongs to |
| Old screen | Support | 0 ms | 160 ms | Fades out, 24 px to the other side |
| Pill under the tab | Support | 0 ms | 300 ms | Slides to the tab |
| Tab bar | Static | | | |

- The copy can't be tapped, VoiceOver doesn't see it, and it is gone after its movement. A tap always reaches the new screen.
- Only what was in view is copied, so a long History doesn't slow it down.
- After a swipe back the phone has already moved the screen, so nothing moves (as today).
- **Why not the browser's own View Transitions:** they block taps while they run, and they can't be tried here on Safari's engine.

### 4.3 Screen by screen

| Screen | What moves |
|---|---|
| Tab bar | The pill. The icon of the tab moves once: the cup steams, the bag hops, the clock runs back, the sliders slide |
| Today | The bean rolls in. Another bag: the old bean rolls out and the next one in, the wash changes colour, the card comes in from the side. Espresso or Filter: the card comes from the side of that button. The machine button fills while it warms up, and steams |
| Drink | The layers in the glass rise and sink |
| Bags | The beans roll into their tiles, one after the other, the first seven only |
| Bag | The picture flies in. Its water waves, its honey drips, its bubbles rise, three times, and then it rests. The trail draws itself |
| History | The same pictures, and they fly to the shot's page |
| Shot timer | The button grows out of Pull shot. A ripple at Lever up. The coffee has a wave on it, and after First drip two streams run into it. One ring spreads as the window opens. At Lever down the screen drains away and the form is under it |
| Brew timer | Water pours in from the kettle, bubbles rise while it steeps, the stream runs and the server fills with a wave |
| Taste | The picked answer springs. A lemon and cocoa stand at the two ends |
| After saving | The old number moves aside for the new one. Dialed in: the halves join and small beans fly out, once |
| Sheets | Follow the finger, and close with a swipe down |
| Folds, Undo, ticks, chips | Open and close, leave the way they came, draw themselves, spring |
| Setup | A bar fills from step to step, with a drawing for each |
| Taste check | The three cups change places, and lift at the end |

### 4.4 What doesn't move

- **The recipe's numbers.** They never count up or roll. They arrive with their card, already right.
- The digits of a running timer, and the colours of the timer: both change at once.
- A field K is typing in, and error messages.
- Anything after K's finger: a button works from the first moment, also while a screen is still arriving.

### 4.5 Loops

Only for something that is going on right now: a running timer, a machine warming up. Everything else plays once, or three times and then rests.

### 4.6 Less motion

With Reduce Motion on, nothing travels, rolls or loops. Things fade and change colour.

## 5. Files

| File | Job |
|---|---|
| `src/app/beanLook.ts` | From a coffee to what its picture shows. Tested |
| `src/app/flavours.ts` | From tasting notes to chips. Tested |
| `src/app/move.ts` | Which way a screen moves. Tested |
| `src/app/session.ts` | How far the machine has warmed up, 0 to 1. Tested |
| `src/ui/CoffeePicture.tsx` | The tile |
| `src/ui/pictures.tsx` | Flavours, drinks, the change after a shot, empty screens, setup |
| `src/ui/Icon.tsx` | The line icons |
| `src/ui/Pickers.tsx` | Roast level and process, as pictures |
| `src/ui/ScreenChange.tsx` | Old screen out, new screen in, pictures fly |
| `src/ui/folds.ts` | `details` that open and close smoothly |
| `src/pictures.css`, `src/motion.css` | How the pictures look, and how everything moves. `styles.css` keeps the layout |

No new package, and no change to a rule, a recipe or the saved data.

## 6. How I will know it works

- All tests and golden cases pass, and the build runs.
- At 390 by 844 every number of the recipe is still above the button, also with a two-line name, and in Safari's smaller window.
- At 320 px and with very large text nothing is cut off or sticks out.
- Contrast: text 4.5 to 1 and icons 3 to 1, in light and dark, also on the wash.
- 60 frames a second with the processor slowed down four times.
- Every movement can be interrupted: tabs tapped quickly, a sheet caught half way, a fold closed while it opens.
- Taps work while things move, and targets stay 44 px.
- Reduce Motion: nothing travels.
- It works offline, and an app that is already installed updates to it with its data intact.

What I can't check here is a real iPhone. I use Chrome's engine, and Apple's release notes for what Safari can do. One thing is an extra that only shows where the browser has it: beans that roll a little as the list scrolls (Safari 26 and newer).
