import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FILES, getFiles, hasFiles } from './files';

const folder = new URL('../../public/reader/', import.meta.url);

describe('the files in public/reader', () => {
  // The checksums the makers publish (SHA256SUMS in the package the README names).
  it.each([
    [FILES.find, '193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8'],
    [FILES.read, '9ef676d6ed3c88256a2d92c640c44f25b0c40947e111b14b8be8f594091563e6'],
  ])('%s is the one from the makers', (name, sum) => expect(createHash('sha256').update(gunzipSync(readFileSync(new URL(name, folder)))).digest('hex')).toBe(sum));
  it('has a letter for every number the reader gives', () => expect(readFileSync(new URL(FILES.letters, folder), 'utf8').split('\n')).toHaveLength(6905));
});

// Stand-ins for the web server and for the phone's storage.
function phone(files: Record<string, Uint8Array>) {
  const kept = new Map<string, Response>();
  const asked: string[] = [];
  const web = { on: true };
  return {
    kept, asked, web,
    fetch: async (url: string) => {
      asked.push(url.split('/').at(-1)!);
      if (!web.on) throw new TypeError('Failed to fetch');
      const body = files[url.split('/').at(-1)!];
      return body ? new Response(body.slice()) : new Response('Not found', { status: 404 });
    },
    caches: {
      open: async () => ({
        match: async (url: string) => kept.get(url)?.clone(),
        put: async (url: string, r: Response) => void kept.set(url, r),
        keys: async () => [...kept.keys()].map((url) => ({ url })),
        delete: async (url: string) => kept.delete(url),
      }),
    },
  };
}
const text = (s: string) => new TextEncoder().encode(s);
const files = { [FILES.find]: gzipSync('find'), [FILES.read]: gzipSync('read'), [FILES.letters]: text('a\nb'), 'runtime.wasm.gz': gzipSync('runtime') };
const get = (p: ReturnType<typeof phone>, on: (share: number) => void = () => {}) => getFiles('https://app.example/reader/', 'runtime.wasm.gz', on, p as never);
const plain = (b: ArrayBuffer) => new TextDecoder().decode(b);

describe('getting them', () => {
  it('downloads and unpacks them, and says how far it is', async () => {
    const p = phone(files);
    const shares: number[] = [];
    const got = await get(p, (s) => shares.push(s));
    expect([plain(got.find), plain(got.read), plain(got.runtime), got.letters]).toEqual(['find', 'read', 'runtime', 'a\nb']);
    expect(shares.at(-1)).toBe(1);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
  });
  it('keeps them, so the second time needs no internet and shows no download', async () => {
    const p = phone(files);
    await get(p);
    p.web.on = false;
    const shares: number[] = [];
    expect(plain((await get(p, (s) => shares.push(s))).runtime)).toBe('runtime');
    expect(p.asked).toHaveLength(4);
    expect(shares).toEqual([]);
  });
  it('throws away the files of an older version', async () => {
    const p = phone(files);
    p.kept.set('https://app.example/reader/runtime-old.wasm.gz', new Response('old'));
    await get(p);
    expect([...p.kept.keys()].filter((k) => k.includes('old'))).toEqual([]);
  });
  it('keeps nothing of a download that was cut off, and gets only that one again', async () => {
    const p = phone({ ...files, [FILES.read]: files[FILES.read].subarray(0, 12) });
    await expect(get(p)).rejects.toThrow('download');
    expect([...p.kept.keys()].some((k) => k.includes(FILES.read))).toBe(false);
  });
  it('says so when there is no internet, or a file is missing', async () => {
    const p = phone(files);
    p.web.on = false;
    await expect(get(p)).rejects.toThrow('download');
    await expect(get(phone({ ...files, [FILES.find]: undefined as never }))).rejects.toThrow('download');
  });
  it('still reads when the phone has no place to keep them', async () => {
    const p = phone(files);
    expect(plain((await getFiles('https://app.example/reader/', 'runtime.wasm.gz', () => {}, { fetch: p.fetch } as never)).find)).toBe('find');
    const full = { ...p, caches: { open: async () => ({ ...(await p.caches.open()), put: async () => { throw new DOMException('Full', 'QuotaExceededError'); } }) } };
    expect(plain((await getFiles('https://app.example/reader/', 'runtime.wasm.gz', () => {}, full as never)).read)).toBe('read');
  });
  it('knows whether they are on the phone', async () => {
    const p = phone(files);
    expect(await hasFiles(p as never)).toBe(false);
    await get(p);
    expect(await hasFiles(p as never)).toBe(true);
    expect(await hasFiles({} as never)).toBe(false);
  });
  it('takes a file the server had already unpacked', async () => {
    expect(plain((await get(phone({ ...files, [FILES.find]: text('find') }))).find)).toBe('find');
  });
});
