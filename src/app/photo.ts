// K's photos of a coffee, its bag and its beans, ready to show. The pictures are not
// loaded with the rest of the data: each comes out of storage the first time it is
// needed, and is there at once after that.
import { useEffect, useState } from 'react';
import type { BeansSeen } from '../reader/beans';
import { keepBeans, keepPhoto } from '../reader/photo';
import { db } from '../storage/db';
import { beansPhotoId, saveBeansPhoto, savePhoto } from '../storage/photos';
import type { Bean } from '../storage/types';

const ready = new Map<string, string | null>(); // the address of each picture in memory. null: it is not in storage
const coming = new Map<string, Promise<void>>(); // out of storage once, also when two places show it
const keyOf = (id: string, at: string) => `${id} ${at}`; // a new photo has a new time

async function hold(key: string, image: string | undefined): Promise<void> {
  ready.set(key, image ? URL.createObjectURL(await (await fetch(image)).blob()) : null);
}

function load(id: string, key: string): Promise<void> {
  if (!coming.has(key)) {
    coming.set(key, db.photos.get(id)
      .then((row) => hold(key, row?.image))
      .catch((e) => { console.error(e); ready.set(key, null); }) // the drawing takes its place
      .finally(() => coming.delete(key)));
  }
  return coming.get(key)!;
}

// The photo K has just taken. It develops in front of K's eyes, once.
let taken: string | null = null;
export const developed = () => { taken = null; };

// waiting: there is one, but it isn't here yet.
export interface Shown { src: string | null; waiting: boolean; fresh: boolean }

function usePicture(id: string, at: string | undefined): Shown {
  const key = at ? keyOf(id, at) : null;
  const [, setLoaded] = useState<string>();
  useEffect(() => {
    if (key === null || ready.has(key)) return;
    let gone = false;
    void load(id, key).then(() => { if (!gone) setLoaded(key); });
    return () => { gone = true; };
  }, [id, key]);
  return key === null ? { src: null, waiting: false, fresh: false } : { src: ready.get(key) ?? null, waiting: !ready.has(key), fresh: key === taken };
}
export const usePhoto = ({ id, photo }: Pick<Bean, 'id' | 'photo'>): Shown => usePicture(id, photo?.at);
export const useBeansPhoto = ({ id, beans_photo }: Pick<Bean, 'id' | 'beans_photo'>): Shown => usePicture(beansPhotoId(id), beans_photo?.at);

// A photo K took or picked for a coffee that is already there.
export async function setPhoto(beanId: string, file: Blob): Promise<void> {
  const [kept, now] = [await keepPhoto(file), new Date()];
  await hold(taken = keyOf(beanId, now.toISOString()), kept.image);
  await savePhoto(beanId, kept, now);
}

// The one of its beans. Gives back what the app saw in it.
export async function setBeansPhoto(beanId: string, file: Blob): Promise<BeansSeen> {
  const [{ kept, seen }, now] = [await keepBeans(file), new Date()];
  await hold(taken = keyOf(beansPhotoId(beanId), now.toISOString()), kept.image);
  await saveBeansPhoto(beanId, kept, now);
  return seen;
}
