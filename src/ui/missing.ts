import { calm } from '../app/device';

const NO = [0, -7, 6, -4, 3, -1, 0]; // pixels, from side to side
const LOOK_MS = 90; // K gets there first

// What still needs an answer, after a tap on Save: K is taken to the first one, and
// each of them shakes its head. Again with every tap.
export function showMissing(): void {
  requestAnimationFrame(() => {
    document.querySelector('[aria-invalid]:not(fieldset), fieldset[aria-invalid] input')?.scrollIntoView({ block: 'center' });
    if (calm()) return;
    for (const el of document.querySelectorAll('[aria-invalid]')) (el.closest('.field') ?? el).animate(NO.map((x) => ({ translate: `${x}px` })), { duration: 340, delay: LOOK_MS });
  });
}
