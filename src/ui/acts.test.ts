import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ICON_NAMES } from './Icon';

const css = readFileSync('src/acts.css', 'utf8');
const acting = new Set([...css.matchAll(/\[data-icon='([a-z]+)'\]/g)].map((m) => m[1]));

test('every icon does something', () => {
  expect(ICON_NAMES.filter((name) => !acting.has(name))).toEqual([]);
});

test('no movement is written for an icon that is gone', () => {
  expect([...acting].filter((name) => !(ICON_NAMES as string[]).includes(name))).toEqual([]);
});

test('an icon only moves while it acts, and only where K allows movement', () => {
  const rules = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {'), css.indexOf('\n}\n'));
  for (const [rule] of rules.matchAll(/^ {2}[^@{}]*\{[^}]*animation:[^}]*\}/gm)) expect(rule).toContain('[data-acts]');
  expect(css.slice(0, css.indexOf('@media (prefers-reduced-motion'))).not.toContain('animation:');
});
