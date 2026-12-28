// The two photos K keeps of a coffee: its bag and its beans. The coffee says that
// there is one and what it showed; the picture is in a store of its own. Both change
// together, or not at all.
import { db, type CoffeeDb } from './db';
import type { BagColour, Bean, PhotoPart } from './types';

export interface KeptPhoto { image: string; colour: BagColour | null }
export interface KeptBeans { image: string; light: number | null; part: PhotoPart | null } // null when the app couldn't find them

// The id of the picture of a coffee's beans. The bag's has the id of the coffee.
export const beansPhotoId = (beanId: string) => `${beanId} beans`;

export const savePhoto = (beanId: string, { image, colour }: KeptPhoto, now: Date, d: CoffeeDb = db): Promise<void> =>
  save(beanId, { photo: { at: now.toISOString(), colour } }, beanId, image, d);
export const saveBeansPhoto = (beanId: string, { image, light, part }: KeptBeans, now: Date, d: CoffeeDb = db): Promise<void> =>
  save(beanId, { beans_photo: { at: now.toISOString(), light, part } }, beansPhotoId(beanId), image, d);

async function save(beanId: string, changes: Partial<Bean>, id: string, image: string, d: CoffeeDb): Promise<void> {
  await d.transaction('rw', d.beans, d.photos, async () => {
    const bean = await d.beans.get(beanId);
    if (!bean) throw new Error('No such coffee');
    await d.beans.put({ ...bean, ...changes });
    await d.photos.put({ id, image });
  });
}

// Both give back what they took away, for Undo.
export async function removePhoto(beanId: string, d: CoffeeDb = db): Promise<KeptPhoto | null> {
  const was = await remove(beanId, 'photo', beanId, d);
  return was && { image: was.image, colour: was.bean?.photo?.colour ?? null };
}
export async function removeBeansPhoto(beanId: string, d: CoffeeDb = db): Promise<KeptBeans | null> {
  const was = await remove(beanId, 'beans_photo', beansPhotoId(beanId), d);
  const { light = null, part = null } = was?.bean?.beans_photo ?? {};
  return was && { image: was.image, light, part };
}

function remove(beanId: string, field: 'photo' | 'beans_photo', id: string, d: CoffeeDb): Promise<{ bean?: Bean; image: string } | null> {
  return d.transaction('rw', d.beans, d.photos, async () => {
    const [bean, row] = [await d.beans.get(beanId), await d.photos.get(id)];
    await d.beans.update(beanId, { [field]: undefined }); // Dexie takes a field away this way
    await d.photos.delete(id);
    return row ? { bean, image: row.image } : null;
  });
}
