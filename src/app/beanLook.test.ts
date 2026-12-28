import { expect, it } from 'vitest';
import { beanLook, draftLook } from './beanLook';

const bean = { id: 'b1', process_normalised: 'washed' as const, roast_class_resolved: 'light' as const, species: ['arabica'], decaf: false };

it('takes the process and the roast level from the coffee', () =>
  expect(beanLook(bean)).toMatchObject({ process: 'washed', roast: 'light', round: false, decaf: false, state: null }));
it('gives a coffee without arabica a rounder bean', () => {
  expect(beanLook({ ...bean, species: ['robusta'] }).round).toBe(true);
  expect(beanLook({ ...bean, species: ['arabica', 'robusta'] }).round).toBe(false);
  expect(beanLook({ ...bean, species: [] }).round).toBe(false);
});
it('has the colour of K\'s own bag once there is a photo of it', () => {
  const colour = { hue: 32, chroma: 0.15, light: 0.65 };
  expect(beanLook({ ...bean, photo: { at: '', colour } }).own).toEqual(colour);
  expect([beanLook(bean).own, beanLook({ ...bean, photo: { at: '', colour: null } }).own]).toEqual([null, null]);
});
it('shows a bag in the freezer and a finished one', () => {
  expect(beanLook(bean, 'frozen').state).toBe('frozen');
  expect(beanLook(bean, 'finished').state).toBe('finished');
  expect(beanLook(bean, 'active').state).toBeNull();
});
it('lays the bean of one coffee the same way every time', () => expect(beanLook(bean)).toEqual(beanLook({ ...bean })));
it('lays the beans of different coffees differently, but never far from the usual', () => {
  const looks = Array.from({ length: 40 }, (_, i) => beanLook({ ...bean, id: `bean-${i}` }));
  expect(new Set(looks.map((l) => l.tilt)).size).toBeGreaterThan(8);
  expect(Math.max(...looks.map((l) => Math.abs(l.tilt)))).toBeLessThanOrEqual(14);
  expect(new Set(looks.map((l) => l.flip)).size).toBe(2);
});
it('builds up while the form is filled in', () => {
  expect(draftLook({ process: '', roast_class: '', species: ['arabica'], decaf: false })).toMatchObject({ process: null, roast: null, round: false });
  expect(draftLook({ process: 'honey', roast_class: '', species: ['robusta'], decaf: true })).toMatchObject({ process: 'honey', roast: null, round: true, decaf: true });
});
