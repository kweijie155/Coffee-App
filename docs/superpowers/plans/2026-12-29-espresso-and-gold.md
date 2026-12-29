# Espresso and gold: plan

**Goal:** replace green and turquoise by the espresso and gold of the app's icon, light by default, on every screen.

**How:** all colours are CSS variables in `src/styles.css`. New roles are added there (main, ombre, good), then each file moves its marks to the right role. Design: `docs/superpowers/specs/2026-12-29-espresso-and-gold-design.md`.

- [x] 1. Tests first (`src/app/palette.test.ts`): contrast of every pair in both looks, the ombré under the words, one ground colour in the page, the manifest and the start page, no turquoise in any style file.
- [x] 2. Tokens for light and dark in `src/styles.css`; `index.html`, `vite.config.ts`.
- [x] 3. Roles: main buttons, the next move, picked chips, timer, beads and charts.
- [x] 4. The coffees: tones of the processes and of photographed bags (`src/app/tone.ts`), drawings (`src/pictures.css`), water, steel, china, soap.
- [x] 5. Depth: warm shadows, cards, the dark panels.
- [x] 6. The dark look, screen by screen.
- [ ] 7. Checks: all tests, axe, contrast on the real screens, 320 px, large text, Reduce Motion, update from the live version.
- [ ] 8. SPEC 4.8 and history, README pictures, before and after pictures for K, then ask before it goes live.
