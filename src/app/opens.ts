import { SLOW_OPEN_MS } from '../config';

// Now and then a phone doesn't open what an app saved, or doesn't answer at all. The
// screens never hear of it: they wait for their data, and Dexie's live queries keep this
// one error to themselves. So the opening itself is watched until the data is there.
// Gives back how to stop.
export function watchOpening(store: { open: () => PromiseLike<unknown> }, stuck: (why: Error) => void): () => void {
  let over = false;
  const stop = () => { over = true; clearTimeout(late); };
  const tell = (why: Error) => {
    if (over) return;
    stop();
    stuck(why);
  };
  const late = setTimeout(() => tell(new Error('No answer from the storage of this phone.')), SLOW_OPEN_MS);
  store.open().then(undefined, tell);
  return stop;
}
