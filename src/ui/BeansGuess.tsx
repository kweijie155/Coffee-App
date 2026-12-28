import { useState } from 'react';
import { ROAST } from '../app/words';
import type { RoastClass } from '../engine';
import { roastFromBeans, type BeansSeen, type PhotoRoast } from '../reader/beans';
import { keepBeans } from '../reader/photo';
import type { KeptBeans } from '../storage/photos';
import { Banner, Technical } from './bits';
import { Dish } from './BeansDish';
import { Icon } from './Icon';
import { TakePhoto } from './PickPhoto';

// How to take it, and what to do differently when the app couldn't tell.
export const HOW = 'Put a few beans on white paper, in daylight and without the flash.';
export const WHY = 'The app compares them with the paper, so it can tell how dark they are.';
export const TRY: Record<Extract<BeansSeen, { problem: string }>['problem'], string> = {
  'no paper': 'It needs white paper to compare them with. Leave some of it empty around the beans.',
  'no beans': "It couldn't find roasted beans in this photo. Take it from above, with a few beans in the middle.",
  'too dark': 'This photo is too dark. Take it near a window, without the flash.',
};

// In the form: the roast level isn't on the bag, so the beans themselves show it.
// roast: what the form says now.
export function BeansGuess({ roast, onSeen }: { roast: RoastClass | null; onSeen: (kept: KeptBeans, level: PhotoRoast | null) => void }) {
  const [photo, setPhoto] = useState<{ kept: KeptBeans; seen: BeansSeen } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Error | null>(null);
  const seen = photo?.seen;

  async function take([file]: File[]) {
    setBusy(true);
    setFailed(null);
    await keepBeans(file).then((taken) => {
      setPhoto(taken);
      onSeen(taken.kept, 'light' in taken.seen ? roastFromBeans(taken.seen.light) : null);
    }, setFailed);
    setBusy(false);
  }

  return (
    <div className="beans-guess">
      <Dish photo={photo && { src: photo.kept.image, part: photo.kept.part, fresh: true }} roast={roast} />
      <div>
        <div aria-live="polite">
          {!seen ? <><p><strong>Not on the bag?</strong> {HOW}</p></>
            : 'light' in seen ? <p><strong>They look {ROAST[roastFromBeans(seen.light)].toLowerCase()}.</strong> A photo tells this only roughly, so it counts as a guess.</p>
              : <p><strong>The app couldn't tell how dark they are.</strong> {TRY[seen.problem]}</p>}
        </div>
        <TakePhoto className="button small" busy={busy} onPick={(files) => void take(files)}><Icon name="camera" />{seen ? 'New photo' : 'Photo of the beans'}</TakePhoto>
      </div>
      {failed && <Banner tone="warn"><strong>That photo couldn't be opened.</strong><span>Try it again, or take another one.</span><Technical error={failed} /></Banner>}
    </div>
  );
}
