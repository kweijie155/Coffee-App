import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BeanLook } from '../app/beanLook';
import { closeUp } from '../app/labelFacts';
import { hasFiles, ReaderError } from '../reader/files';
import type { Piece } from '../reader/lines';
import { readBag, type Photo, type Step } from '../reader/photo';
import { stopReader } from '../reader/reader';
import { Banner, Technical } from './bits';
import { CoffeePicture } from './CoffeePicture';
import { Icon } from './Icon';
import { ChoosePhoto, TakePhoto } from './PickPhoto';

type Problem = 'no text' | { error: ReaderError; again: () => void };
interface Shown {
  busy: Step['step'] | null;
  share: number; // of the download
  photo: Photo | null;
  boxes: Piece['box'][]; // where there is text
  read: number; // how many of them have been read
  problem: Problem | null;
}
const START: Shown = { busy: null, share: 0, photo: null, boxes: [], read: 0, problem: null };

const BUSY: Record<NonNullable<Shown['busy']>, string> = {
  photo: 'Opening the photo',
  download: 'Getting the text reader, only this first time',
  start: 'Starting the text reader',
  look: 'Looking for text',
  read: 'Reading the text',
};

const after = (shown: Shown, step: Step): Shown => ({
  ...shown,
  busy: step.step,
  ...(step.step === 'photo' && { photo: step.photo, boxes: [], read: 0 }),
  ...(step.step === 'download' && { share: step.share }),
  ...(step.step === 'read' && { boxes: step.boxes, read: step.done }),
});

// The bag in the viewfinder, until K has picked a process
const SAMPLE: BeanLook = { process: 'natural', roast: 'medium_light', round: false, decaf: false, state: null, tilt: 0, flip: false, own: null };

interface Props {
  look: BeanLook;
  brought: File[] | null; // K took the photo on another screen
  onRead: (pieces: Piece[], adding: boolean) => void; // the text and its places. adding: another side of the same bag
  onPhoto: (photo: Blob | null) => void; // the first side of the bag, to keep with the coffee. null: K took it back
  children?: ReactNode; // what came out of it, once something did
}

// A photo of the bag, read on the phone itself. The card shows what is happening to it.
export function PhotoCard({ look, brought, onRead, onPhoto, children }: Props) {
  const [shown, setShown] = useState(START);
  const [first, setFirst] = useState(false); // the reader isn't on this phone yet
  const [OtherSide, setOtherSide] = useState(() => ChoosePhoto); // comes the same way as the first photo
  const run = useRef(0); // a reading that was stopped must not write here any more
  const reading = useRef(false);
  const give = useRef({ onRead, onPhoto }); // the form changes while a photo is being read
  const { busy, photo, boxes, read, problem } = shown;

  useEffect(() => { give.current = { onRead, onPhoto }; });
  useEffect(() => { void hasFiles().then((here) => setFirst(!here)); }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => stop, []);
  useEffect(() => {
    if (brought) take(brought);
  }, []); // only the one it was opened with

  function stop() {
    run.current += 1;
    if (reading.current) stopReader();
    reading.current = false;
  }

  async function start(files: File[], adding: boolean) {
    stop();
    const mine = run.current;
    const stopped = () => mine !== run.current;
    reading.current = true;
    setShown((s) => ({ ...s, busy: 'photo', problem: null }));
    let found = false;
    let problem: Problem | null = null;
    try {
      for (const file of files) {
        const pieces = await readBag(file, (step) => {
          if (stopped()) return;
          if (step.step === 'photo' && !adding && file === files[0]) give.current.onPhoto(step.photo.jpeg);
          setShown((s) => after(s, step));
        });
        if (stopped()) return;
        if (pieces.length > 0) give.current.onRead(pieces, adding || found);
        found ||= pieces.length > 0;
      }
      setFirst(false);
      if (!found) problem = 'no text';
    } catch (e) {
      if (stopped()) return;
      problem = { error: e instanceof ReaderError ? e : new ReaderError('failed', e), again: () => void start(files, adding) };
    }
    reading.current = false;
    setShown((s) => ({ ...s, busy: null, problem }));
  }

  const choose = (files: File[]) => { setOtherSide(() => ChoosePhoto); void start(files, false); };
  const take = (files: File[]) => { setOtherSide(() => TakePhoto); void start(files, false); };

  const share = busy === 'download' ? shown.share : busy === 'read' ? read / Math.max(1, boxes.length) : null; // null: can't be known
  const { scale, x, y } = closeUp(boxes, photo?.width ?? 1, photo?.height ?? 1);
  return (
    <div className="photo">
      {photo ? (
        <figure key={photo.url} className="shot" style={{ '--w': photo.width, '--h': photo.height } as CSSProperties}>
          <div className="shot-in" style={{ transform: `translate(${x * 100}%, ${y * 100}%) scale(${scale})` }}>
            <img src={photo.url} alt="Your photo of the bag" />
            <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
              {boxes.map((box, i) => <polygon key={i} points={box.map((p) => p.join(',')).join(' ')} className={i < read ? 'read' : undefined} style={{ '--nth': i } as CSSProperties} />)}
            </svg>
          </div>
          {(busy === 'look' || busy === 'read') && <i className="scan" />}
        </figure>
      ) : (
        <>
          <TakePhoto className="finder" busy={!!busy} onPick={take}>
            <i /><i /><i /><i />
            <CoffeePicture look={look.process ? look : SAMPLE} size="m" />
            <span className="button primary"><Icon name="camera" />Take a photo</span>
          </TakePhoto>
          {!busy && <ChoosePhoto className="button wide" several onPick={choose} />}
        </>
      )}
      {!photo && !busy && <p className="hint">Your phone reads the text itself, so the photo stays on it.{first && ' The first time, it downloads about 10 MB for that.'}</p>}
      {busy && (
        <div className="reading">
          <p role="status">{BUSY[busy]}</p>
          <button type="button" className="button small" onClick={() => { stop(); onPhoto(null); setShown(START); }}>Stop</button>
          <i key={busy} className={share === null ? 'how-far unknown' : 'how-far'} style={{ '--share': share ?? 0 } as CSSProperties} />
        </div>
      )}
      {problem === 'no text' && <Banner tone="warn"><strong>No text found.</strong><span>Go closer, hold the label flat, and keep your own shadow off it.</span></Banner>}
      {problem && problem !== 'no text' && (
        <Banner tone="warn">
          <strong>{{ download: "The text reader couldn't be downloaded.", photo: "This file couldn't be opened as a photo." }[problem.error.why as string] ?? "This phone couldn't start the text reader."}</strong>
          <span>{problem.error.why === 'download' ? 'It needs the internet the first time.' : problem.error.why === 'photo' ? 'Please pick another one.' : 'You can copy the text yourself: open the photo in Photos, hold your finger on the text, tap Copy All, and paste it below.'}</span>
          {problem.error.why !== 'photo' && <button type="button" className="button small" onClick={problem.again}>Try again</button>}
          <Technical error={problem.error.cause instanceof Error ? problem.error.cause : new Error(String(problem.error.cause ?? problem.error.why))} />
        </Banner>
      )}
      {children}
      {photo && !busy && (
        <div className="buttons">
          {children && <OtherSide className="button small" several onPick={(files) => void start(files, true)}><Icon name="more" />Other side</OtherSide>}
          <ChoosePhoto className="button small" several onPick={choose}><Icon name="camera" />New photo</ChoosePhoto>
        </div>
      )}
    </div>
  );
}
