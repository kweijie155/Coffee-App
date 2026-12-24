// The files the reader needs, about 10 MB. Too much to put in the app for
// somebody who never takes a photo, so they are downloaded the first time and
// then kept on the phone.
export const FILES = {
  find: 'find-ppocrv6-tiny.onnx.gz', // finds where there is text
  read: 'read-ppocrv6-tiny.onnx.gz', // reads one line of it
  letters: 'letters-ppocrv6-tiny.txt', // what each number that "read" gives stands for
};
// Only for the progress bar.
const BYTES = { find: 1_590_000, read: 4_106_000, letters: 28_000, runtime: 3_800_000 };
const STORE = 'text-reader';

export interface ReaderFiles {
  find: ArrayBuffer;
  read: ArrayBuffer;
  runtime: ArrayBuffer;
  letters: string;
}
type Name = keyof typeof BYTES;
type Web = { fetch: typeof fetch; caches?: CacheStorage };

export class ReaderError extends Error {
  constructor(public why: 'download' | 'memory' | 'failed' | 'stopped' | 'photo', cause?: unknown) {
    super(why, { cause });
  }
}

async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  // Some servers unpack a .gz on the way.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.slice().buffer;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function download(url: string, fetcher: typeof fetch, onBytes: (n: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetcher(url);
  if (!response.ok || !response.body) throw new Error(`${response.status} for ${url}`);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const body = response.body.getReader();
  for (let part = await body.read(); !part.done; part = await body.read()) {
    parts.push(part.value);
    onBytes(part.value.length);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

// Without a place to keep them (a full phone, a private tab), they are downloaded each time.
const openStore = (web: Web) => web.caches?.open(STORE).catch(() => undefined);

// Whether they are on the phone, so the app can say so before a large download.
export async function hasFiles(web: Web = globalThis): Promise<boolean> {
  const store = await openStore(web);
  return ((await store?.keys())?.length ?? 0) >= Object.keys(BYTES).length;
}

// onShare gets how much of the download is done, from 0 to 1. It isn't called
// when everything is on the phone already.
export async function getFiles(base: string, runtime: string, onShare: (share: number) => void, web: Web = globalThis): Promise<ReaderFiles> {
  const store = await openStore(web);
  const names = Object.entries({ ...FILES, runtime }) as [Name, string][];
  const got = new Map(names.map(([name]) => [name, 0]));
  let missing: Name[] = [];
  let last = 0;
  const report = (name: Name, bytes: number) => {
    got.set(name, got.get(name)! + bytes);
    const share = missing.reduce((n, m) => n + Math.min(got.get(m)!, BYTES[m]), 0) / missing.reduce((n, m) => n + BYTES[m], 0);
    if (share > last) onShare((last = share));
  };

  const kept = await Promise.all(names.map(([, file]) => store?.match(base + file)));
  missing = names.filter((_, i) => !kept[i]).map(([name]) => name);
  const files = await Promise.all(
    names.map(async ([name, file], i) => {
      if (kept[i]) return unpack(new Uint8Array(await kept[i].arrayBuffer()));
      try {
        const bytes = await download(base + file, (url) => web.fetch(url), (n) => report(name, n));
        const unpacked = await unpack(bytes); // fails when the end is missing
        await store?.put(base + file, new Response(bytes)).catch(() => {});
        return unpacked;
      } catch (cause) {
        throw new ReaderError('download', cause);
      }
    }),
  );
  if (missing.length > 0) {
    if (last < 1) onShare(1);
    const wanted = new Set(names.map(([, file]) => base + file));
    for (const { url } of (await store?.keys()) ?? []) if (!wanted.has(url)) await store!.delete(url);
  }
  const [find, read, letters, wasm] = files;
  return { find, read, letters: new TextDecoder().decode(letters), runtime: wasm };
}
