import type { CSSProperties } from 'react';

// A name in large letters beside a photo: how wide its widest word is, in ems of the
// app's own font (Barlow Semi Condensed), so that the letters can be made small enough
// for it (.bag-card in src/beans.css). A little too wide on purpose.
const WIDE = /[mwMW&@%]/;
const NARROW = /[iljI.,'’!]/;
const width = (letter: string) => (WIDE.test(letter) ? 0.78 : NARROW.test(letter) ? 0.26 : /\p{Lu}/u.test(letter) ? 0.57 : /[frt1-]/.test(letter) ? 0.37 : 0.51);
const ANYWHERE = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/; // Chinese, Japanese and Korean can break between any two letters

export const widest = (name: string): number =>
  Math.max(1, ...name.split(/\s+|(?<=-)/).map((word) => (ANYWHERE.test(word) ? 1.1 : [...word].reduce((sum, letter) => sum + width(letter), 0))));
export const nameStyle = (name: string) => ({ '--widest': widest(name).toFixed(2) }) as CSSProperties;
