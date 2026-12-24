import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWorker, ToWorker } from './reader';

// A stand-in for the worker: every new one answers with the next script.
let scripts: ((ask: ToWorker) => FromWorker[])[];
let made: { asked: ToWorker[]; stopped: boolean }[];
class FakeWorker {
  onmessage?: (e: { data: FromWorker }) => void;
  onerror?: (e: { message: string }) => void;
  me = { asked: [] as ToWorker[], stopped: false };
  script = scripts.shift();
  constructor() { made.push(this.me); }
  postMessage(ask: ToWorker) {
    this.me.asked.push(ask);
    queueMicrotask(() => { for (const data of this.script?.(ask) ?? []) if (!this.me.stopped) this.onmessage?.({ data }); });
  }
  terminate() { this.me.stopped = true; }
}
const image = { data: new Uint8ClampedArray(16), width: 2, height: 2 } as ImageData;
const done: FromWorker = { step: 'done', pieces: [] };
const failed = (why: 'download' | 'failed'): FromWorker => ({ step: 'failed', why, detail: '' });

let reader: typeof import('./reader');
beforeEach(async () => {
  [scripts, made] = [[], []];
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', { baseURI: 'https://app.example/coffee/' });
  vi.resetModules();
  reader = await import('./reader');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('reading a photo', () => {
  it('passes on how far it is, and uses the same worker for the next one', async () => {
    scripts = [() => [{ step: 'look' }, done]];
    const steps: string[] = [];
    await reader.readPhoto(image, (p) => steps.push(p.step));
    await reader.readPhoto(image);
    expect(steps).toEqual(['look']);
    expect(made).toHaveLength(1);
    expect(made[0].asked[0]).toMatchObject({ base: 'https://app.example/coffee/reader/', width: 2, height: 2 });
  });
  it('tries once more with half the memory when it does not start, and remembers that', async () => {
    scripts = [() => [failed('failed')], () => [done], () => [done]];
    await reader.readPhoto(image);
    reader.stopReader();
    await reader.readPhoto(image);
    expect(made.map((w) => w.asked[0].pages)).toEqual([4096, 2048, 2048]);
  });
  it('gives up after that, but tries again with the next photo', async () => {
    scripts = [() => [failed('failed')], () => [failed('failed')], () => [done]];
    await expect(reader.readPhoto(image)).rejects.toMatchObject({ why: 'memory' });
    await expect(reader.readPhoto(image)).resolves.toEqual([]);
  });
  it('does not blame the memory when the download failed', async () => {
    scripts = [() => [failed('download')], () => [done]];
    await expect(reader.readPhoto(image)).rejects.toMatchObject({ why: 'download' });
    await reader.readPhoto(image);
    expect(made.map((w) => w.asked[0].pages)).toEqual([4096, 4096]);
  });
  it('can be stopped halfway, and then reads the next photo', async () => {
    scripts = [() => [{ step: 'look' }], () => [done]];
    const reading = expect(reader.readPhoto(image)).rejects.toMatchObject({ why: 'stopped' });
    await vi.advanceTimersByTimeAsync(10);
    reader.stopReader();
    await reading;
    await expect(reader.readPhoto(image)).resolves.toEqual([]);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(made.map((w) => w.asked[0].pages)).toEqual([4096, 4096]);
  });
  it('gives the memory back after a minute without photos', async () => {
    scripts = [() => [done]];
    await reader.readPhoto(image);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(made[0].stopped).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(made[0].stopped).toBe(true);
  });
  it('does not wait forever for a worker that hangs', async () => {
    scripts = [() => [{ step: 'look' }], () => []];
    const reading = expect(reader.readPhoto(image)).rejects.toMatchObject({ why: 'memory' });
    await vi.advanceTimersByTimeAsync(100_000);
    await reading;
  });
});
