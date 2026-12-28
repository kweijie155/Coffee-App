import { expect, it } from 'vitest';
import { hand, handed } from './handover';

const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' });

it('keeps a photo for the form that asks with the right number', () => {
  const id = hand([photo('front.jpg')]);
  expect(handed(id)!.map((f) => f.name)).toEqual(['front.jpg']);
  expect(handed(id)).not.toBeNull(); // React asks twice while K's app is being worked on
});
it('has nothing for a form that was opened without one, or with an old number', () => {
  const old = hand([photo('old.jpg')]);
  const id = hand([photo('new.jpg')]);
  expect(handed(undefined)).toBeNull();
  expect(handed(old)).toBeNull();
  expect(handed(id)!.map((f) => f.name)).toEqual(['new.jpg']);
});
