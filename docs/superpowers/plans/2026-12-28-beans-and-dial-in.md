# Beans and Dial in: implementation plan

> Carried out by Claude in this session, step by step (superpowers: executing-plans, test-driven-development, verification-before-completion). Steps use checkboxes.

**Goal:** a collection of beans with K's own photos, shots linked to each coffee, a Dial in tab with a map of the shots, and better visuals on every screen.

**Design:** [2026-12-28-beans-and-dial-in-design.md](../specs/2026-12-28-beans-and-dial-in-design.md)

**How:** pure functions first (colour, freshness, collection, map), each with its tests, then the screens that draw them. Photos get a store of their own; everything else stays where it is. No new packages.

**After every task:** `npx tsc --noEmit -p .`, `npx vitest run` in shards, commit, push. No pull request and nothing published before K agrees.

**Changed on the way** (the design says how it was built):

- `BagColour` is `{ hue, chroma, light }`, and the shades of a card are worked out in `src/app/tone.ts`.
- `keepPhoto(file)` has no turn: the browser already turns a photo the right way up.
- `src/app/repeat.ts` in place of `OwnPlan`: only which shot is repeated gets stored, and its grind moves with the age of the beans.
- One ticket for espresso and one for filter in place of the "Dial in" buttons and "What worked".
- History shows the drawn bag in the coffee's colour. K's photos would take too much memory in a long list.
- The photo sheet is part of `src/screens/Coffee.tsx`, and the taste pictures are on the five answers.
- Added: deleting a bag that nothing was made with.

---

## Task 1: photos in the store and in the backup

Files: `src/storage/types.ts`, `db.ts`, `backup.ts`, `export-schema.json`, new `photos.ts`, `src/config.ts`; tests `src/storage/photos.test.ts`, `storage.test.ts`.

```ts
// types.ts
export interface BagColour { hue: number; chroma: number; deep: boolean } // oklch; deep: a dark bag
export interface BeanPhoto { at: string; colour: BagColour | null }        // null: white or grey, nothing to take
export interface Photo { id: string; image: string }                       // id: the bean's. image: a JPEG as a data: address
// Bean gets: photo?: BeanPhoto; buy_again?: boolean

// photos.ts
export interface KeptPhoto { image: string; colour: BagColour | null }
export async function savePhoto(beanId: string, kept: KeptPhoto, now: Date, d?: CoffeeDb): Promise<void>; // both rows or neither
export async function removePhoto(beanId: string, d?: CoffeeDb): Promise<void>;
```

- [x] Tests: a photo is stored and the bean says so; a second one takes its place; removing it clears both; an unknown bean stores nothing; export has the photo and import brings it back; a version 4 file reads as version 5 with no photos; a file with a photo for a coffee that isn't there is refused; an image that isn't a JPEG data address is refused.
- [x] Dexie `version(2).stores({ photos: 'id' })`, `STORES` with `photos`, `SCHEMA_VERSION = 5`, `MIGRATE[4]` and an empty `photos` store for older files.
- [x] The full suite, then commit "Room for one photo per coffee, in the backup too".

## Task 2: the colour of a bag

Files: new `src/reader/colour.ts` + test; `src/reader/photo.ts` (`keepPhoto`).

```ts
export function colourOf(rgba: ArrayLike<number>, width: number, height: number): BagColour | null;
export async function keepPhoto(file: Blob, turn: Turn): Promise<KeptPhoto>; // 1000 px, JPEG 0.8, and its colour from a copy 60 px wide
```

- [x] Tests with drawn pixels: an orange bag on wood gives orange; navy on wood gives blue and deep; kraft on a white counter gives kraft; white on wood gives null; white with a large red logo gives red; a photo filled by the bag works; a single colour works; nothing (0 px) gives null.
- [x] Method: pixels to OKLab; the middle counts more than the edge; hue bins of 24 degrees by strength; what the outer frame has too is taken off; the best bin needs a minimum share, else null; `deep` when most of the middle is darker than 0.45.
- [x] In the browser: the 16 photos of part 2, a sheet with photo and colour side by side, looked at.
- [x] Commit "The colour of a coffee bag, from its photo".

## Task 3: how fresh

Files: `docs/knowledge-bank/data/espresso_rules.json` (`peak_days`), chapters 04 and 07, `src/engine/types.ts`, new `src/app/freshness.ts` + test.

```json
"peak_days": { "very_light": [14, 28], "light": [10, 21], "medium_light": [8, 17], "medium": [7, 14], "medium_dark": [4, 10], "dark": [2, 7],
  "tag": "consensus (04, Rest after roast); medium_light and medium_dark lie between their neighbours: heuristic" }
```

```ts
export interface Freshness { day: number; ready: number; best: [number, number]; state: 'resting' | 'ready' | 'best' | 'past'; frozen: boolean; words: string }
export function freshness(bean: Bean, bag: Bag, now: Date, rules?: Rules): Freshness;
```

- [x] Tests: each state at its edges (the last resting day, the first best day, the last best day, the day after); freezer days don't count; one day is "1 day"; a frozen bag says it is waiting; every roast has a window that starts no earlier than its shortest rest.
- [x] `npm run golden`: no difference.
- [x] Commit.

## Task 4: the collection

Files: new `src/app/collection.ts` + test.

```ts
export interface Line { kind: 'espresso' | 'filter'; entry: LogEntry | null; dialed: boolean }
export interface Coffee { bean: Bean; roaster: Roaster | null; bag: Bag; bags: Bag[]; entries: LogEntry[]; lines: Line[]; last: string }
export function collection(data: Data): Coffee[];
export interface Chip { id: string; label: string; count: number }
export function chips(coffees: Coffee[]): Chip[];
export type Order = 'last' | 'fresh' | 'name';
export function pick(coffees: Coffee[], by: { chip: string | null; text: string; order: Order }, now: Date): Coffee[];
```

- [x] Tests: two bags of one coffee are one coffee with the open bag; frozen before finished; newest wins among equals; lines hold the last balanced entry, else the last one, and only the kinds that were brewed; not brewed gives one line, by what the coffee is meant for; the order; search in name, roaster, country, notes, without capitals or accents; a chip that would keep all or none doesn't appear; a coffee with no bag can't break it.
- [x] Commit.

## Task 5: the Beans tab

Files: new `src/screens/Beans.tsx`, `src/ui/BagCard.tsx`, `src/ui/Window.tsx`, `src/ui/Freshness.tsx`, `src/beans.css`; `src/App.tsx`, `src/app/move.ts`, `src/ui/Icon.tsx`, `src/app/beanLook.ts` (`tone`).

```ts
export function tone(bean: Bean): BagColour; // of its photo, else of its process
export function usePhoto(bean: Bean): string | null; // from the store, remembered so it is there at once the next time
```

- [x] Tabs "Dial in" and "Beans", their icons, and every sentence that said Today.
- [x] Card, window, freshness track, lines, sticker, the freezer, the shelf, the panel with search, order and chips, the empty state.
- [x] Pictures in light and dark at 402x874; contrast measured on all hues. **Send K a first picture.**
- [x] Commit.

## Task 6: K's photo, from the form and later

Files: `src/ui/PhotoCard.tsx`, `src/screens/BagForm.tsx`, new `src/ui/PhotoSheet.tsx`.

- [x] The first photo K reads is kept when the bag is saved, with a way to say no; a photo that can't be kept doesn't stop the save.
- [x] On the coffee: take, choose, change, remove (with Undo).
- [x] It develops, and the card takes its colour.
- [x] Run through in the browser with three photos, one sideways. Commit.

## Task 7: the page of a coffee

Files: new `src/screens/Coffee.tsx`, `src/ui/Ticket.tsx`; `src/screens/Bags.tsx` goes.

- [x] Hero, heart, dial in, curve, tickets, linked shots and brews, its bags, recipes, facts.
- [x] "Would you buy it again?" on finishing a bag.
- [x] Commit.

## Task 8: the Dial in tab

Files: `src/screens/Today.tsx` becomes `DialIn.tsx`; new `src/app/shotMap.ts` + test, `src/ui/ShotMap.tsx`, `src/ui/WhichCoffee.tsx`; `src/ui/DialRing.tsx`, `src/app/grind.ts`.

```ts
export interface Bead { id: string; grind: number; taste: number; feel: 'sour' | 'bitter' | 'balanced' | ''; n: number }
export function shotMap(entries: LogEntry[], rules?: Rules): Bead[]; // taste from -2 (sour) to 2 (bitter); beads on one spot sit side by side
export interface OwnPlan { from: string; plan: ShotPlan; after: string | null } // "Use this again", until the next shot
```

- [x] Tests: places, beads on one spot, shots without a taste, a bag with none; an own plan holds until the next shot, not for another bag, and not once its shot is gone.
- [x] The header with the sheet, the map on the ring's scale and turning with it, the flush in one line, "Use this again" from a ticket and from a shot.
- [x] Commit.

## Task 9: History, the shot's page and the taste questions

- [x] Photos and colours in the rows, the two weeks above them; lemon and chocolate larger.
- [x] Commit.

## Task 10: motion

- [x] The table in the design, built with Emil's `animate` and `mobile-native`, then `review-animations` over all of it.
- [x] A film at full size to look at, slowed down where something passes quickly.
- [x] Commit.

## Task 11: review, checks and words

- [x] impeccable: critique, audit, polish. Every finding fixed or answered.
- [x] All screens: light, dark, 320 px, 200% text, Reduce Motion; touch targets; contrast; screen reader names.
- [x] 60 coffees with photos; an update from the live version with data; a backup out and in; offline.
- [x] SPEC, chapters 04, 07 and 08, README (new pictures), the design documents of part 2 where they said photos aren't kept.
- [x] Before and after pictures and a film for K. Tell K what changed. Ask before it goes live. K said yes on 28 December.
