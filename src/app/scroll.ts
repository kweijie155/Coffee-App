// The app scrolls inside #root, never the page itself: an iPhone draws a scroll
// bar on every page, and only leaves it out for an area inside one (styles.css).
export const scrollArea = () => document.getElementById('root')!;
// Returns nothing: newer browsers give a promise here, which an effect can't have.
export function scrollToTop(): void {
  scrollArea().scrollTop = 0;
}

// Closing the keyboard can leave an iPhone's page pushed up, even one that can't
// scroll, with an empty strip at the bottom.
export function settleAfterKeyboard(): void {
  document.addEventListener('focusout', (e) => { if (!e.relatedTarget) window.scrollTo(0, 0); });
}
