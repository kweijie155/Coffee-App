# Motion everywhere: the design

K's words: "Use design.md skill I just installed and hyperframes to animate the app, whatever can be animated should be animated. I want it packed with animate but still looks good, so your best."

K sees a film and pictures of it first. Nothing goes live before K says so.

## The idea

**Every surface behaves like the thing it shows.** Coffee pours, sloshes and drains. Beans roll, drop and bounce. Grounds fall out of the dial, fine or coarse. Foil glints when the light goes over it. Paper is printed, torn off and turned over. A metal dial has weight. So there can be a lot of motion, and it still reads as one app.

## Where it comes from

- **design-md:** `starbucks.md`, the file the skill names for a warm food or drink app. Only its style, no name or logo. Taken from it: everything that can be pressed goes down to 0.95 at once; a springy mark on ticks and choices; solid floods of colour instead of gradients; layered soft shadows; gold only for a ceremony. The app keeps its own colours and type.
- **HyperFrames:** it makes films, so nothing of it runs in the app. Its guide to motion is used here: arrive slowly and leave quickly, a spring by its weight, the next thing starts when the last one is a third to a half done, a new entrance for each kind of thing, a change of screen has a cause. Also its list of what looks generated: everything fading and sliding up, endless breathing and floating, rings around a click. And it makes the film for K.
- **Emil Kowalski's guides:** one leading movement for each event, nothing blocks a tap, transform and opacity only, everything survives being interrupted. His advice to animate little is not followed, because K asked for a lot. What he says about often-used things is: they get the shortest motion.

## Rules

1. One thing leads on each screen. The rest follows, all within 900 ms. Everything can be used at once.
2. A number never shows a wrong value. While K turns the dial it is right at once. When something else changes it, only the digits that changed roll, in 320 ms, and the real text under them is right from the start.
3. What has landed stands still. Two things may move after that: what is going on right now (a running timer, a machine warming up), and one small picture at a time, every few seconds (block D).
4. The same act looks the same everywhere: pressed goes down, picked pops, done is wiped clean, deleted falls to grounds, a good shot throws beans.
5. Gold is for a ceremony: a shot in the window, a coffee dialed in.
6. Reduce Motion: things only fade. No grains, no opening, no pictures that come alive.
7. No library. Transform and opacity, run by the browser's own animations, so they stay smooth while a screen is being built.

## Building blocks

| | What | Where |
|---|---|---|
| A | **Grains**: beans, grounds, drops and crumbs that are thrown, fall and are gone. The path of each one is worked out before it flies, with weight and air, and the browser plays it. | `src/app/grains.ts` (sums, tested), `src/ui/scatter.ts` |
| B | **Rolling digits**: a copy of the number rolls, the text under it is already right, so VoiceOver reads one number. | `src/app/digits.ts` (tested), `src/ui/Rolling.tsx` |
| C | **Springs** of three weights, as CSS curves worked out from the physics. | `src/styles.css` |
| D | **Still life**: every few seconds one picture on the screen does something small, such as a glint over the foil. Not while K touches or scrolls, and it rests after a minute without a touch. | `src/app/life.ts` (tested), `src/ui/life.ts` |
| E | **Icons act**: each icon does what it stands for, once, when its button is pressed or its part of the page comes into view. | `src/ui/acts.ts`, `src/acts.css` |
| F | **The opening**: the bean of the app's icon waits while the app loads, cracks along its seam, and the first screen is inside. Drawn on the page's own colour, like the strip behind the phone's clock. | `index.html`, `src/ui/opening.ts` |

## Screen by screen

| Screen | Leads | Follows | Under the finger |
|---|---|---|---|
| Opening | the bean cracks open | the first screen settles behind it | nothing is blocked |
| Dial in | the ring turns to its setting, the digits roll from the last one | stats roll, the glass slides in and its coffee sloshes | grounds fall from the pointer at each notch, fine to coarse by the setting; the pointer flicks against the notches |
| Shot timer | the first drops, then the stream, which gets thinner and lighter | splashes where it lands, crema along the surface | a flood of colour from the time when the window opens; stopped in the window, beans fly |
| Log the shot | a cup that shows what K picks: a lemon or chocolate falls in, its colour changes | ripples | missing answers shake |
| Page of a shot | the number rolls from the old setting to the new one | the shot is printed like a receipt, the comparison slides apart | |
| Beans | bags are put down, light runs over the foil while K scrolls | rings of cups fill, stickers are pressed on when seen, the shelf sways | the heart throws beans |
| Page of a coffee | the hill of its days is drawn and the bean rolls over it | flavours pop up one by one, beans pour into the jar, tickets | a tap shakes the jar, a used ticket is torn off |
| History | beans fall into the small calendar | the dish of the last days fills | |
| The month | the beans fall into their days, day by day | the sums count along | the page is turned like a calendar's |
| Where they grew | a ring of light runs out from Singapore, and each place lights up when it gets there | a bean travels home from each | names come out one by one |
| Upkeep | rings fill up to where they are | the gear is put down | Done: brushed clean, crumbs fly |
| Recipes, settings, set-up | what they have now | icons act one after another | |
| Brew timer | water runs from the kettle in circles | the bloom bubbles, drops fall into the server | |
| Everywhere | the pill of the tabs stretches to the next tab | what is in a panel follows it a little late | ticks and choices spring |

## What stays still on purpose

The time on both timers. Text, once it is there. The numbers K reads while grinding. Whatever is under K's finger.

## How it is checked

- Sums (grains, digits, still life) have tests, written first.
- Films of each movement, frame by frame, light and dark, 320 to 430 px wide.
- Time for each frame with the processor four times slower, before and after.
- With Reduce Motion nothing travels. Taps in the middle of a movement work. VoiceOver's text is unchanged. No layout moves.
- The usual checks: all tests, golden cases, accessibility, contrast, size of what can be tapped.

## Not in this round

Sound, tilting the phone (iPhone asks for permission at each start), three-dimensional models, and new functions.
