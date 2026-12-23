// Starts the reader when a photo comes in, and stops it when it has been idle for
// a while: a phone doesn't get that memory back any other way.
import { ReaderError } from './files';
import type { Piece } from './lines';

export type Progress =
  | { step: 'download'; share: number } // 0 to 1, only the first time
  | { step: 'start' }
  | { step: 'look' }
  | { step: 'read'; boxes: Piece['box'][]; done: number }; // lines found, and how many are read
export type ToWorker = { base: string; pages: number; pixels: ArrayBuffer; width: number; height: number };
export type FromWorker = Progress | { step: 'done'; pieces: Piece[] } | { step: 'failed'; why: ReaderError['why']; detail: string };

// Memory to ask for, in pages of 64 KB: 256 MB, or 128 MB when the phone refuses.
const PAGES = [4096, 2048];
const IDLE_MS = 60_000;
const STUCK_MS = 45_000;

let worker: Worker | undefined;
let level = 0;
let idle: ReturnType<typeof setTimeout> | undefined;

export function stopReader(): void {
  clearTimeout(idle);
  worker?.terminate();
  worker = undefined;
}

function ask(image: ImageData, onProgress: (p: Progress) => void): Promise<Piece[]> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const to = worker;
  const pixels = image.data.slice().buffer;
  return new Promise((resolve, reject) => {
    let stuck: ReturnType<typeof setTimeout>;
    const alive = () => {
      clearTimeout(stuck);
      stuck = setTimeout(() => reject(new ReaderError('failed', 'No answer')), STUCK_MS);
    };
    alive();
    to.onerror = (e) => { clearTimeout(stuck); reject(new ReaderError('failed', e.message)); };
    to.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      alive();
      if (data.step === 'done' || data.step === 'failed') clearTimeout(stuck);
      if (data.step === 'done') resolve(data.pieces);
      else if (data.step === 'failed') reject(new ReaderError(data.why, data.detail));
      else onProgress(data);
    };
    to.postMessage({ base: new URL('reader/', document.baseURI).href, pages: PAGES[level], pixels, width: image.width, height: image.height } satisfies ToWorker, [pixels]);
  });
}

export async function readPhoto(image: ImageData, onProgress: (p: Progress) => void = () => {}): Promise<Piece[]> {
  clearTimeout(idle);
  for (;;) {
    try {
      const pieces = await ask(image, onProgress);
      idle = setTimeout(stopReader, IDLE_MS);
      return pieces;
    } catch (e) {
      stopReader();
      const why = e instanceof ReaderError ? e.why : 'failed';
      if (why === 'download') throw e;
      // It could be the memory, so try once more with less.
      if (level === PAGES.length - 1) throw new ReaderError('memory', e);
      level += 1;
    }
  }
}
