// Two photos per coffee, its bag and its beans: in a store of their own, and in the backup.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { describeBackup, makeBackup, readBackup, restoreBackup, type Backup } from './backup';
import { CoffeeDb, defaultSettings } from './db';
import { removeBeansPhoto, removePhoto, saveBeansPhoto, savePhoto } from './photos';
import { bag, bean, roaster } from './testData';

const now = new Date('2026-12-28T09:30:00');
const kept = { image: 'data:image/jpeg;base64,/9j/4AAQ', colour: { hue: 32, chroma: 0.15, light: 0.65 } };
const beans = { image: 'data:image/jpeg;base64,BBBB', light: 28.4, part: { x: 0.2, y: 0.1, w: 0.4, h: 0.5 } };
let d: CoffeeDb;
let n = 0;

beforeEach(async () => {
  d = new CoffeeDb(`photos-${n++}`);
  await d.settings.put(defaultSettings);
  await d.roasters.put(roaster);
  await d.beans.put(bean());
  await d.bags.put(bag());
});

describe('the photo of a coffee', () => {
  it('is stored, and the coffee says that it is there and what colour it gave', async () => {
    await savePhoto('b1', kept, now, d);
    expect(await d.photos.toArray()).toEqual([{ id: 'b1', image: kept.image }]);
    expect((await d.beans.get('b1'))!.photo).toEqual({ at: now.toISOString(), colour: kept.colour });
  });
  it('takes the place of the one before', async () => {
    await savePhoto('b1', kept, now, d);
    await savePhoto('b1', { image: 'data:image/jpeg;base64,AAAA', colour: null }, now, d);
    expect(await d.photos.toArray()).toEqual([{ id: 'b1', image: 'data:image/jpeg;base64,AAAA' }]);
    expect((await d.beans.get('b1'))!.photo!.colour).toBeNull();
  });
  it('goes completely when it is removed', async () => {
    await savePhoto('b1', kept, now, d);
    await removePhoto('b1', d);
    expect(await d.photos.count()).toBe(0);
    expect(await d.beans.get('b1')).toEqual(bean());
  });
  it('is given back when it is removed, so K can undo that', async () => {
    await savePhoto('b1', kept, now, d);
    const removed = await removePhoto('b1', d);
    expect(removed).toEqual(kept);
    await savePhoto('b1', removed!, now, d);
    expect((await d.beans.get('b1'))!.photo!.colour).toEqual(kept.colour);
  });
  it('gives nothing back when there was none', async () => {
    expect(await removePhoto('b1', d)).toBeNull();
    expect(await d.beans.get('b1')).toEqual(bean());
  });
  it('is not kept for a coffee that is not there', async () => {
    await expect(savePhoto('nobody', kept, now, d)).rejects.toThrow();
    expect(await d.photos.count()).toBe(0);
  });
});

describe('the photo of its beans', () => {
  it('is stored beside the one of the bag, and the coffee says how light they are', async () => {
    await savePhoto('b1', kept, now, d);
    await saveBeansPhoto('b1', beans, now, d);
    expect(await d.photos.toArray()).toEqual([{ id: 'b1', image: kept.image }, { id: 'b1 beans', image: beans.image }]);
    const coffee = (await d.beans.get('b1'))!;
    expect(coffee.beans_photo).toEqual({ at: now.toISOString(), light: 28.4, part: beans.part });
    expect(coffee.photo!.colour).toEqual(kept.colour);
  });
  it('is kept when the app could not tell how light they are', async () => {
    await saveBeansPhoto('b1', { ...beans, light: null, part: null }, now, d);
    expect((await d.beans.get('b1'))!.beans_photo!.light).toBeNull();
  });
  it('goes alone when it is removed, and comes back', async () => {
    await savePhoto('b1', kept, now, d);
    await saveBeansPhoto('b1', beans, now, d);
    const removed = await removeBeansPhoto('b1', d);
    expect(removed).toEqual(beans);
    expect(await d.photos.toArray()).toEqual([{ id: 'b1', image: kept.image }]);
    expect((await d.beans.get('b1'))!.beans_photo).toBeUndefined();
    await saveBeansPhoto('b1', removed!, now, d);
    expect((await d.beans.get('b1'))!.beans_photo!.light).toBe(28.4);
    expect(await removeBeansPhoto('nobody', d)).toBeNull();
  });
});

describe('photos in the backup', () => {
  const exported = async () => JSON.stringify(await makeBackup(now, d));
  const edit = async (change: (b: Omit<Backup, 'stores'> & { stores: Record<string, any[]> }) => void) => {
    const b = JSON.parse(await exported());
    change(b);
    return readBackup(JSON.stringify(b));
  };
  beforeEach(async () => {
    await savePhoto('b1', kept, now, d);
    await saveBeansPhoto('b1', beans, now, d);
  });

  it('go out and come back in', async () => {
    const read = await readBackup(await exported());
    if (!read.ok) throw new Error(read.problems.join());
    const other = new CoffeeDb(`photos-${n++}`);
    await restoreBackup(read.backup, other);
    expect(await other.photos.toArray()).toEqual(await d.photos.toArray());
    expect(await other.beans.toArray()).toEqual(await d.beans.toArray());
  });
  it('are counted in the words about the file', async () => {
    expect(describeBackup(await makeBackup(now, d))).toContain('2 photos');
    await removePhoto('b1', d);
    expect(describeBackup(await makeBackup(now, d))).toContain('1 photo');
    await removeBeansPhoto('b1', d);
    expect(describeBackup(await makeBackup(now, d))).not.toContain('photo');
  });
  it('are missing in a file from before photos (version 4), which still imports', async () => {
    const read = await edit((b) => { b.schema_version = 4; delete (b.stores as any).photos; delete b.stores.beans[0].photo; delete b.stores.beans[0].beans_photo; });
    expect(read).toMatchObject({ ok: true, backup: { schema_version: 6, stores: { photos: [], beans: [{ id: 'b1' }] } } });
  });
  it('are read from a file of before the beans had one (version 5)', async () => {
    const read = await edit((b) => { b.schema_version = 5; b.stores.photos.pop(); delete b.stores.beans[0].beans_photo; });
    expect(read).toMatchObject({ ok: true, backup: { schema_version: 6, stores: { photos: [{ id: 'b1' }], beans: [{ id: 'b1', photo: { colour: kept.colour } }] } } });
  });
  it('must belong to a coffee', async () => {
    for (const id of ['nobody', 'nobody beans', 'beans', 'b1 bag']) {
      expect(await edit((b) => { b.stores.photos[1].id = id; }), id).toEqual({ ok: false, problems: ['1 photos belong to a coffee that is not in the file.'] });
    }
  });
  it('must say how light the beans are as a lightness, or not at all', async () => {
    for (const light of [-1, 101, 'dark', undefined]) expect((await edit((b) => { b.stores.beans[0].beans_photo.light = light; })).ok, String(light)).toBe(false);
    expect((await edit((b) => { Object.assign(b.stores.beans[0].beans_photo, { light: null, part: null }); })).ok).toBe(true);
    for (const part of [{ x: 0, y: 0, w: 0, h: 1 }, { x: 0, y: 0, w: 1 }, { x: 2, y: 0, w: 1, h: 1 }, undefined]) expect((await edit((b) => { b.stores.beans[0].beans_photo.part = part; })).ok, JSON.stringify(part)).toBe(false);
  });
  it('must be a picture', async () => {
    for (const image of ['https://example.com/a.jpg', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', '']) {
      expect((await edit((b) => { b.stores.photos[0].image = image; })).ok, image).toBe(false);
    }
  });
  it('must have a colour that CSS can draw', async () => {
    for (const colour of [{ hue: 'red', chroma: 0.1, light: 0.5 }, { hue: 30, chroma: 5, light: 0.5 }, { hue: 30, chroma: 0.1 }, { hue: 30, chroma: 0.1, light: 2 }]) {
      expect((await edit((b) => { b.stores.beans[0].photo.colour = colour; })).ok, JSON.stringify(colour)).toBe(false);
    }
  });
  it('and whether to buy a coffee again', async () => {
    expect((await edit((b) => { b.stores.beans[0].buy_again = true; })).ok).toBe(true);
    expect((await edit((b) => { b.stores.beans[0].buy_again = 'yes'; })).ok).toBe(false);
  });
});
