// The photo K keeps of a coffee bag, one per coffee. The coffee says that there is
// one and what colour it gave; the picture is in a store of its own. Both change
// together, or not at all.
import { db, type CoffeeDb } from './db';
import type { BagColour } from './types';

export interface KeptPhoto { image: string; colour: BagColour | null }

export async function savePhoto(beanId: string, { image, colour }: KeptPhoto, now: Date, d: CoffeeDb = db): Promise<void> {
  await d.transaction('rw', d.beans, d.photos, async () => {
    const bean = await d.beans.get(beanId);
    if (!bean) throw new Error('No such coffee');
    await d.beans.put({ ...bean, photo: { at: now.toISOString(), colour } });
    await d.photos.put({ id: beanId, image });
  });
}

// Gives back what it took away, for Undo.
export async function removePhoto(beanId: string, d: CoffeeDb = db): Promise<KeptPhoto | null> {
  return d.transaction('rw', d.beans, d.photos, async () => {
    const [bean, row] = [await d.beans.get(beanId), await d.photos.get(beanId)];
    await d.beans.update(beanId, { photo: undefined }); // Dexie takes a field away this way
    await d.photos.delete(beanId);
    return row ? { image: row.image, colour: bean?.photo?.colour ?? null } : null;
  });
}
