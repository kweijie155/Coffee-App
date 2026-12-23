# Bean pictures and motion: plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every logic change starts with a failing test (superpowers:test-driven-development). What only moves or is drawn is checked in the browser, because the test setup has no screen.

**Goal:** Give every coffee its own picture and make the whole app move like coffee, without touching a recipe.

**Architecture:** Two small tested files work out what to draw (`beanLook.ts`, `flavours.ts`). Components draw it in SVG. CSS holds nearly all motion; `ScreenChange.tsx` and `folds.ts` cover what CSS can't do. No new package.

**Tech Stack:** React 19, TypeScript, plain CSS, SVG, the browser's `element.animate()`, Vitest, Playwright for the checks.

**Design:** `docs/superpowers/specs/2026-12-23-bean-pictures-and-motion-design.md`

---

## Files

| File | New or changed | Job |
|---|---|---|
| `src/app/beanLook.ts`, `beanLook.test.ts` | new | A coffee to what its picture shows |
| `src/app/flavours.ts`, `flavours.test.ts` | new | Tasting notes to chips |
| `src/app/move.ts`, `move.test.ts` | changed | Tabs move left or right |
| `src/app/session.ts`, `session.test.ts` | changed, new test | How warm the machine is, 0 to 1 |
| `src/ui/CoffeePicture.tsx` | new | A coffee's bag |
| `src/ui/Flavours.tsx`, `src/ui/flavours/*.svg` | new | Tasting notes as chips, and their drawings |
| `src/ui/Scenes.tsx` | new | Drinks, changes, empty screens, setup |
| `src/ui/Icon.tsx` | changed | More line icons, a soft fill, parts that move |
| `src/ui/Pickers.tsx` | new | Roast level and process as pictures |
| `src/ui/ScreenChange.tsx` | new, out of `App.tsx` | Old screen out, new screen in |
| `src/ui/folds.ts` | new | `details` open and close smoothly |
| `src/ui/bits.tsx` | changed | Sheet that slides out and can be swiped, headings with an icon, stats and facts with an icon |
| `src/pictures.css`, `src/motion.css` | new | Looks of the pictures, all motion |
| every screen in `src/screens/` | changed | Uses the above |

## Task 1: What a coffee looks like

- [x] **Test first**, `src/app/beanLook.test.ts`:

```ts
import { expect, it } from 'vitest';
import { beanLook, draftLook } from './beanLook';

const bean = { id: 'b1', process_normalised: 'washed', roast_class_resolved: 'light', species: ['arabica'], decaf: false } as const;

it('takes the process and the roast level from the coffee', () =>
  expect(beanLook({ ...bean, species: ['arabica'] })).toMatchObject({ process: 'washed', roast: 'light', round: false, decaf: false, state: null }));
it('gives a coffee without arabica a rounder bean', () => {
  expect(beanLook({ ...bean, species: ['robusta'] }).round).toBe(true);
  expect(beanLook({ ...bean, species: ['arabica', 'robusta'] }).round).toBe(false);
  expect(beanLook({ ...bean, species: [] }).round).toBe(false);
});
it('shows a bag in the freezer and a finished one', () => {
  expect(beanLook({ ...bean, species: ['arabica'] }, 'frozen').state).toBe('frozen');
  expect(beanLook({ ...bean, species: ['arabica'] }, 'finished').state).toBe('finished');
  expect(beanLook({ ...bean, species: ['arabica'] }, 'active').state).toBeNull();
});
it('lays the bean of one coffee the same way every time', () =>
  expect(beanLook({ ...bean, species: [] })).toEqual(beanLook({ ...bean, species: [] })));
it('lays the beans of different coffees differently, but never far from the usual', () => {
  const tilts = Array.from({ length: 40 }, (_, i) => beanLook({ ...bean, id: `bean-${i}`, species: [] }).tilt);
  expect(new Set(tilts).size).toBeGreaterThan(8);
  expect(Math.max(...tilts.map(Math.abs))).toBeLessThanOrEqual(14);
});
it('builds up while the form is filled in', () => {
  expect(draftLook({ process: '', roast_class: '', species: ['arabica'], decaf: false })).toMatchObject({ process: null, roast: null });
  expect(draftLook({ process: 'honey', roast_class: '', species: ['robusta'], decaf: true })).toMatchObject({ process: 'honey', roast: null, round: true, decaf: true });
});
```

- [x] Run `npx vitest run src/app/beanLook.test.ts`. Expected: FAIL, the file `./beanLook` doesn't exist.
- [x] **Write** `src/app/beanLook.ts`:

```ts
export interface BeanLook {
  process: Process | null; // null: not picked yet
  roast: RoastClass | null;
  round: boolean; // robusta, liberica and excelsa are rounder, with a straight seam
  decaf: boolean;
  state: 'frozen' | 'finished' | null;
  tilt: number; // degrees away from how a bean usually lies
  flip: boolean; // the seam curves the other way
}
export function beanLook(bean: LookOf, status?: BagStatus): BeanLook;
export function draftLook(draft: Pick<BagDraft, 'process' | 'roast_class' | 'species' | 'decaf'>): BeanLook;
```

- [x] Run it again. Expected: PASS.
- [x] **Draw** `src/ui/CoffeePicture.tsx`: a `span.coffee` with `data-process`, `data-roast` and `data-state`. In it: the paper bag (zigzag top, side fold, valve) as one `svg`, and the label, an `svg` of 64 by 64 in this order: what is behind the bean, the bean (shadow, two halves, seam, shine), what is in front of it, frost. Then the signs on the corners: snowflake, moon, shot or brew. Colours come from `src/pictures.css`, so dark mode can change them. Props: `{ look: BeanLook; size?: 's' | 'm' | 'l'; fly?: string }`; `fly` becomes `data-fly`, used in Task 5.
- [x] Look at all 5 processes by 6 roast levels, at 46, 64 and 96 px, light and dark. Commit.

## Task 2: Flavours

- [x] **Test first**, `src/app/flavours.test.ts`:

```ts
import { expect, it } from 'vitest';
import { flavours } from './flavours';

const names = (notes: string) => flavours(notes).map((f) => [f.word, f.picture]);

it('splits notes the way bags print them', () => {
  expect(names('Jasmine, peach; black tea')).toEqual([['Jasmine', 'flower'], ['Peach', 'peach'], ['Black tea', 'tea']]);
  expect(names('milk chocolate / hazelnut\ncaramel & orange')).toEqual([['Milk chocolate', 'chocolate'], ['Hazelnut', 'nut'], ['Caramel', 'caramel'], ['Orange', 'citrus']]);
});
it('takes the longest word that fits', () => {
  expect(names('grapefruit')).toEqual([['Grapefruit', 'citrus']]);
  expect(names('white grape')).toEqual([['White grape', 'grape']]);
  expect(names('pineapple')).toEqual([['Pineapple', 'tropical']]);
  expect(names('green apple')).toEqual([['Green apple', 'apple']]);
});
it('keeps a note it does not know, without a picture', () => expect(names('umami')).toEqual([['Umami', null]]));
it('shows each note once', () => expect(names('Peach, peach')).toHaveLength(1));
it('leaves whole sentences alone', () => expect(flavours('A coffee that reminds me of a long summer evening by the sea')).toEqual([]));
it('has nothing to show for no notes', () => expect(flavours('  ')).toEqual([]));
it('knows every flavour the label rules know', () => {
  const known = Object.values(glossary.tasting_note_priors).filter(Array.isArray).flat() as string[];
  expect(known.filter((word) => flavours(word)[0]?.picture == null)).toEqual([]);
});
```

- [x] Run it, see it fail. Write `flavours(notes: string): { word: string; picture: FlavourName | null }[]`, run it, see it pass.
- [x] Draw the 14 flavours as `src/ui/flavours/*.svg` (`src/ui/Flavours.tsx` shows the chips) and put them under the name on a bag's page. A sentence stays as text in the facts. Commit.

## Task 3: Line icons

- [x] `src/ui/Icon.tsx`: each icon gets its lines and, where it has a body, a soft fill: `{ d: string; body?: string }`. The four tab icons are split into `<path>` parts with a class, so a part can move. New: calendar, clock, stopwatch, snow, scale, thermometer, drop, flame, globe, pin, person, sprout, mountain, bean, moon, book, note, hourglass, flag, gauge, basket, paper, hopper, kettle, machine, grinder, anchor, wrench, save, jar, spoon, camera, check.
- [x] `src/ui/bits.tsx`: `Heading({ icon, children })` for a section, `Fact({ icon, name, children })` for a row of facts, and `Stat` takes `icon`. Use them on Today, a bag's page, a shot's and a brew's page, and Settings.
- [x] Look at them at 18, 24 and 36 px in light and dark. Commit.

## Task 4: Pictures on the screens

- [x] Today's header: picture of 64 px, coffee, roaster on its own line, then days, roast level and process. The wash is `.page.today::before` in the colour `--wash`, a registered `<color>` so that it can fade from one coffee to the next.
- [x] Bags, History, "Their coffees", "Same coffee, new bag", the shot and brew forms, a shot's and a brew's page. In History the espresso or filter icon moves to the corner of the picture.
- [x] `src/ui/Pickers.tsx`: `RoastPicker` and `ProcessPicker`, both on one `PicturePicker` with real radio inputs in a `fieldset`, taking `error`, `hint` and `mark` like `Field`. Add a bag shows the picture of the form beside "Needed for a recipe".
- [x] Headings and coffee names in `var(--figure)`.
- [ ] Check the fold at 390 by 844 and 390 by 664, 320 px, text at 200%, and contrast on the wash. Commit.

## Task 5: From screen to screen

- [x] **Test first**, in `src/app/move.test.ts`, replacing "only swaps between tabs":

```ts
it('moves to the side of the tab', () => {
  expect(moveBetween('/', '/history', false)).toBe('right');
  expect(moveBetween('/settings', '/bags', false)).toBe('left');
});
it('knows the timer goes down again', () => {
  expect(moveBetween('/timer', '/', false)).toBe('down');
  expect(moveBetween('/timer', '/shots/new', false)).toBe('down');
  expect(moveBetween('/brew', '/brews/new', false)).toBe('down');
});
```

- [x] See it fail, change `moveBetween`, see it pass. Correct the two older expectations that said `forward` and `back` for leaving a timer.
- [x] `src/ui/ScreenChange.tsx`, a class component, because only `getSnapshotBeforeUpdate` runs between the tap and the change:
  1. `getSnapshotBeforeUpdate`: for a new path that is not a swipe, copy the screen (`leaving(root)`) and note the box of each `[data-fly]`.
  2. `componentDidUpdate`: set the scroll place, measure each `[data-fly]` of the new screen before it starts to move, set `data-move`, add the copy, and fly.
  3. Both the copy and the flying picture are `inert`, `aria-hidden`, without ids and names, take no taps, and are removed when their animation ends, is cancelled, or the next change starts.
- [x] The scroll handling moves over from `App.tsx` unchanged.
- [x] Tab bar: one `<i className="tab-pill">` placed by `--at`, and the icon parts move while `.active` is set.
- [x] `src/motion.css` takes over the block "Motion" from `styles.css`.
- [x] Browser: tap the four tabs quickly, go back half way through, tap a button on the new screen in the first 100 ms, open a long History. No copy is left behind and nothing is logged. Commit.

## Task 6: Sheets, folds, Undo, ticks

- [ ] `Sheet`: closing plays 240 ms down, then `dialog.close()`. Opening again while it closes catches it where it is. Swipe: from the header, or from the body when it is scrolled to its top; follows 1 to 1, gives way upwards by a fifth, closes past 35% of its height or faster than 0.5 px a millisecond.
- [ ] `src/ui/folds.ts`: one listener on the document for `summary`. Measures both heights, animates the `details` from where it is now, and turns around when tapped half way.
- [ ] `UndoStrip` stays for its last 180 ms while it leaves. `Tick` draws its check mark. `Chips` and `TasteScale` answers spring when picked.
- [ ] Browser: open, close and catch each of them half way; the keyboard (Enter, Escape) still works. Commit.

## Task 7: Today

- [ ] **Test first**, `src/app/session.test.ts`:

```ts
import { expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { warmth } from './session';

const needed = defaultRules.esp.tca_mapping.warmup_warning_below_min;
it('warms up evenly over the minutes the rules ask for', () => {
  expect(warmth(null)).toBe(0);
  expect(warmth(0)).toBe(0);
  expect(warmth(needed / 2)).toBe(0.5);
  expect(warmth(needed)).toBe(1);
  expect(warmth(needed * 3)).toBe(1);
});
```

- [ ] See it fail, write `warmth(minutes: number | null, rules = defaultRules): number`, see it pass.
- [ ] `Machine`: icon, two lines, and a bar with `transform: scaleX(warmth)`. Steam while it is under 1.
- [ ] Bag change: `key={bag.id}` on the picture, the old one rolls out as a copy. Card: `data-from="left|right"` from the last choice, 260 ms, 28 px.
- [ ] `DrinkPicture`: layers move with `transform`, one drawing per drink.
- [ ] Pull shot and Start brew: `pressed(button)` keeps the button's box, and `.timer-button` grows out of it with `clip-path`, 380 ms. Commit.

## Task 8: Timers

- [ ] Shot timer: wave (two paths, 3 and 4.5 s, `transform` only), ripple at Lever up, streams after First drip, one ring as the window opens, drains away at Lever down (from Task 5).
- [ ] Brew timer: water from the kettle while a step pours, bubbles while it steeps, moving dashes in the stream, a wave in the server.
- [ ] The digits stay readable: contrast of digits on wave and stream at least 4.5 to 1. Nothing runs while the timer is not. Commit.

## Task 9: After a shot

- [ ] `BeanMark`: joins only when the page was opened by saving (`useNavigationType() === 'REPLACE'`), then small beans fly out, 700 ms.
- [ ] `ChangePicture` beside the new number for dose, yield, water and temperature: the level goes from the old one to the new one.
- [ ] The trail draws itself from the oldest to the newest, 500 ms in all. Commit.

## Task 10: The other screens

- [ ] Empty Today, Bags and History: a drawing each. Setup: bar and drawing per step. Taste check: three cups that change places, and lift at the end. Taste: lemon and cocoa at the ends. Commit.

## Task 11: Check, publish, tell K

- [ ] `npm test`, `npm run golden` with no difference, `npm run build`.
- [ ] Browser, everything from section 6 of the design. Pictures before and after, and clips.
- [ ] SPEC 4.4 and 4.6, README if a command changed, `docs/screenshots/`.
- [ ] Read the whole difference once more as a reviewer: comments, names, leftovers, no en dash, no hard-coded coffee number.
- [ ] Push, pull request, merge when its checks pass (K asked for this part to go live), check the published app, tell K what changed.
