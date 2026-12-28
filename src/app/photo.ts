// K's photo of a coffee, ready to show. The pictures are not loaded with the rest of
// the data: each comes out of storage the first time it is needed, and is there at
// once after that.
import { useEffect, useState } from 'react';
import { db } from '../storage/db';
import type { Bean } from '../storage/types';

const ready = new Map<string, string | null>(); // the address of each picture in memory. null: it is not in storage

async function load(id: string, key: string): Promise<void> {
  try {
    const photo = await db.photos.get(id);
    ready.set(key, photo ? URL.createObjectURL(await (await fetch(photo.image)).blob()) : null);
  } catch (e) {
    console.error(e); // the drawing takes its place
    ready.set(key, null);
  }
}

// waiting: there is one, but it isn't here yet.
export function usePhoto({ id, photo }: Pick<Bean, 'id' | 'photo'>): { src: string | null; waiting: boolean } {
  const key = photo ? `${id} ${photo.at}` : null; // a new photo has a new time
  const [, setLoaded] = useState<string>();
  useEffect(() => {
    if (key === null || ready.has(key)) return;
    let gone = false;
    void load(id, key).then(() => { if (!gone) setLoaded(key); });
    return () => { gone = true; };
  }, [id, key]);
  return key === null ? { src: null, waiting: false } : { src: ready.get(key) ?? null, waiting: !ready.has(key) };
}
