// Reads the text in a photo, away from the screen's own thread, so the app stays
// smooth while it works. Text recognition: PaddleOCR (public/reader/README.md).
import * as ort from 'onnxruntime-web/wasm';
import { init, setOCREnv } from 'esearch-ocr';
import { getFiles, ReaderError } from './files';
import type { FromWorker, ToWorker } from './reader';

declare const __READER_RUNTIME__: string; // set in vite.config.ts

// ONNX Runtime asks for memory that may grow to 4 GB, and iPhones often refuse
// that much. The app needs about 100 MB, so ask for no more than "pages" of 64 KB.
let pages = 0;
const Memory = WebAssembly.Memory;
WebAssembly.Memory = function (d: WebAssembly.MemoryDescriptor) {
  return new Memory({ ...d, maximum: Math.min(d.maximum ?? pages, pages) });
} as unknown as typeof WebAssembly.Memory;

// The photo is searched for text at half its size: as good, and three times as fast.
const SEARCH_SIZE = 0.5;

const send = (message: FromWorker) => (self as unknown as Worker).postMessage(message);
let tools: ReturnType<typeof start> | undefined;

async function start(base: string) {
  const files = await getFiles(base, __READER_RUNTIME__, (share) => send({ step: 'download', share }));
  send({ step: 'start' });
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = files.runtime;
  setOCREnv({ canvas: (w, h) => new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement });
  let onLine: (done: number) => void = () => {};
  const { det, rec } = await init({ ort, det: { input: files.find, ratio: SEARCH_SIZE }, rec: { input: files.read, decodeDic: files.letters, on: (i) => onLine(i + 1) } });
  ort.env.wasm.wasmBinary = undefined;
  return { det, rec, listen: (f: typeof onLine) => { onLine = f; } };
}

onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    pages = data.pages;
    const { det, rec, listen } = await (tools ??= start(data.base));
    send({ step: 'look' });
    const found = await det(new ImageData(new Uint8ClampedArray(data.pixels), data.width, data.height));
    const boxes = found.map((f) => f.box);
    send({ step: 'read', boxes, done: 0 });
    listen((done) => send({ step: 'read', boxes, done }));
    const pieces = (await rec(found)).filter((p) => p.text.trim());
    send({ step: 'done', pieces: pieces.map(({ text, mean, box }) => ({ text, score: mean, box })) });
  } catch (e) {
    send({ step: 'failed', why: e instanceof ReaderError ? e.why : 'failed', detail: String(e) });
  }
};
