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
let giveUp: (() => void) | undefined; // on the photo being read now

export function stopReader(): void {
  clearTimeout(idle);
  worker?.terminate();
  worker = undefined;
  giveUp?.();
}

function ask(image: ImageData, onProgress: (p: Progress) => void): Promise<Piece[]> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const to = worker;
  const pixels = image.data.slice().buffer;
  return new Promise((resolve, reject) => {
    let stuck: ReturnType<typeof setTimeout>;
    const alive = () => {
      clearTimeout(stuck);
      stuck = setTimeout(() => end(() => reject(new ReaderError('failed', 'No answer'))), STUCK_MS);
    };
    const end = (how: () => void) => {
      clearTimeout(stuck);
      giveUp = undefined;
      how();
    };
    giveUp = () => end(() => reject(new ReaderError('stopped')));
    alive();
    to.onerror = (e) => end(() => reject(new ReaderError('failed', e.message)));
    to.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.step === 'done') return end(() => resolve(data.pieces));
      if (data.step === 'failed') return end(() => reject(new ReaderError(data.why, data.detail)));
      alive();
      onProgress(data);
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
      const why = e instanceof ReaderError ? e.why : 'failed';
      if (why === 'stopped') throw e; // by stopReader, and a new photo may be on its way already
      stopReader();
      if (why === 'download') throw e;
      // It could be the memory, so try once more with less.
      if (level === PAGES.length - 1) throw new ReaderError('memory', e);
      level += 1;
    }
  }
}
