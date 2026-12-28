import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BeanLook } from '../app/beanLook';
import { calm, holdScreenOn } from '../app/device';
import { closeUp } from '../app/labelFacts';
import { askHelper, MOST_PHOTOS } from '../claude/helper';
import { ClaudeProblem } from '../claude/problem';
import { labelQuestion } from '../claude/question';
import { useHelper } from '../claude/useHelper';
import { hasFiles, ReaderError } from '../reader/files';
import type { Piece } from '../reader/lines';
import { photoForClaude, readBag, type Photo, type Step } from '../reader/photo';
import { stopReader } from '../reader/reader';
import { Banner, Technical } from './bits';
import { ClaudeTrouble } from './ClaudeTrouble';
import { CoffeePicture } from './CoffeePicture';
import { Icon } from './Icon';

type Problem =
  | { is: 'no text' }
  | { is: 'reader'; error: ReaderError; again: () => void }
  | { is: 'claude'; error: ClaudeProblem }
  | { is: 'words'; words: string }; // Claude answers, but not with what is on a bag
interface Shown {
  busy: Step['step'] | 'claude' | null;
  share: number; // of the download
  photo: Photo | null;
  boxes: Piece['box'][]; // where there is text
  read: number; // how many of them have been read
  said: string[]; // the lines that Claude has written so far
  problem: Problem | null;
}
const START: Shown = { busy: null, share: 0, photo: null, boxes: [], read: 0, said: [], problem: null };

const BUSY: Record<NonNullable<Shown['busy']>, string> = {
  photo: 'Opening the photo',
  download: 'Getting the text reader, only this first time',
  start: 'Starting the text reader',
  look: 'Looking for text',
  read: 'Reading the text',
  claude: 'Claude is reading your photo',
};

const after = (shown: Shown, step: Step): Shown => ({
  ...shown,
  busy: step.step,
  ...(step.step === 'photo' && { photo: step.photo, boxes: [], read: 0 }),
  ...(step.step === 'download' && { share: step.share }),
  ...(step.step === 'read' && { boxes: step.boxes, read: step.done }),
});

// A button that opens the phone's own menu: take a photo, or choose one or more.
function PickPhoto({ className, onPick, children }: { className: string; onPick: (files: File[]) => void; children: ReactNode }) {
  return (
    <label className={className}>
      <input
        type="file" accept="image/*" multiple className="visually-hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // so the same photo can be picked again
          if (files.length > 0) onPick(files);
        }}
      />
      {children}
    </label>
  );
}

// The bag in the viewfinder, until K has picked a process
const SAMPLE: BeanLook = { process: 'natural', roast: 'medium_light', round: false, decaf: false, state: null, tilt: 0, flip: false, own: null };

interface Props {
  look: BeanLook;
  onRead: (pieces: Piece[], adding: boolean) => void; // the text and its places. adding: another side of the same bag
  onAnswer: (answer: string) => void; // what Claude read, through K's helper
  onPhoto: (photo: Blob | null) => void; // the first side of the bag, to keep with the coffee. null: K took it back
  onAsk: () => void; // K wants to ask by way of the Claude app
  children?: ReactNode; // what came out of it, once something did
}

// A photo of the bag, read on the phone itself, and by Claude when K asks for that.
// The card shows what is happening to it.
export function PhotoCard({ look, onRead, onAnswer, onPhoto, onAsk, children }: Props) {
  const [helper] = useHelper();
  const [shown, setShown] = useState(START);
  const [first, setFirst] = useState(false); // the reader isn't on this phone yet
  const run = useRef(0); // a reading that was stopped must not write here any more
  const reading = useRef(false);
  const asking = useRef<AbortController | null>(null);
  const sides = useRef<{ file: File; turn: Photo['turn'] }[]>([]); // the photos of this bag, for Claude
  const frame = useRef<HTMLElement>(null);
  const give = useRef({ onRead, onAnswer, onPhoto }); // the form changes while a photo is being read
  const { busy, photo, boxes, read, said, problem } = shown;

  useEffect(() => { give.current = { onRead, onAnswer, onPhoto }; });
  useEffect(() => { void hasFiles().then((here) => setFirst(!here)); }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => stop, []);

  function stop() {
    run.current += 1;
    if (reading.current) stopReader();
    reading.current = false;
    asking.current?.abort();
    asking.current = null;
  }

  async function start(files: File[], adding: boolean) {
    stop();
    const mine = run.current;
    const stopped = () => mine !== run.current;
    reading.current = true;
    if (!adding) sides.current = [];
    setShown((s) => ({ ...s, busy: 'photo', problem: null }));
    let found = false;
    let problem: Problem | null = null;
    try {
      for (const file of files) {
        const side = { file, turn: 0 as Photo['turn'] };
        const pieces = await readBag(file, (step) => {
          if (stopped()) return;
          if (step.step === 'photo') {
            side.turn = step.photo.turn;
            if (!sides.current.includes(side)) sides.current = [...sides.current, side].slice(-MOST_PHOTOS);
            if (!adding && file === files[0]) give.current.onPhoto(step.photo.jpeg);
          }
          setShown((s) => after(s, step));
        });
        if (stopped()) return;
        if (pieces.length > 0) give.current.onRead(pieces, adding || found);
        found ||= pieces.length > 0;
      }
      setFirst(false);
      if (!found) problem = { is: 'no text' };
    } catch (e) {
      if (stopped()) return;
      problem = { is: 'reader', error: e instanceof ReaderError ? e : new ReaderError('failed', e), again: () => void start(files, adding) };
    }
    reading.current = false;
    setShown((s) => ({ ...s, busy: null, problem }));
  }

  // One tap: the same photos go to Claude, by way of K's helper.
  async function askClaude() {
    if (!helper || sides.current.length === 0) return onAsk();
    stop();
    const mine = run.current;
    const stopper = (asking.current = new AbortController());
    const letGo = holdScreenOn();
    setShown((s) => ({ ...s, busy: 'claude', said: [], problem: null }));
    frame.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    let problem: Problem | null = null;
    try {
      const pictures: string[] = [];
      for (const { file, turn } of sides.current) pictures.push(await photoForClaude(file, turn)); // one at a time: they are large
      const show = (text: string) => { if (mine === run.current) setShown((s) => ({ ...s, said: text.split('\n').slice(0, -1).filter(Boolean) })); };
      const { text } = await askHelper(helper, { question: labelQuestion(pictures.length), pictures }, (p) => show(p.text), stopper.signal);
      if (mine !== run.current) return;
      if (LINE.test(text)) give.current.onAnswer(text);
      else problem = { is: 'words', words: text };
    } catch (e) {
      if (mine !== run.current) return;
      problem = { is: 'claude', error: ClaudeProblem.from(e) };
    } finally {
      letGo();
    }
    setShown((s) => ({ ...s, busy: null, problem }));
  }

  const share = busy === 'download' ? shown.share : busy === 'read' ? read / Math.max(1, boxes.length) : null; // null: can't be known
  const { scale, x, y } = closeUp(boxes, photo?.width ?? 1, photo?.height ?? 1);
  return (
    <div className="photo">
      {photo ? (
        <figure ref={frame} key={photo.url} className="shot" style={{ '--w': photo.width, '--h': photo.height } as CSSProperties}>
          <div className="shot-in" style={{ transform: `translate(${x * 100}%, ${y * 100}%) scale(${scale})` }}>
            <img src={photo.url} alt="Your photo of the bag" />
            <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
              {boxes.map((box, i) => <polygon key={i} points={box.map((p) => p.join(',')).join(' ')} className={i < read ? 'read' : undefined} style={{ '--nth': i } as CSSProperties} />)}
            </svg>
          </div>
          {(busy === 'look' || busy === 'read' || busy === 'claude') && <i className="scan" />}
        </figure>
      ) : (
        <PickPhoto className={busy ? 'finder busy' : 'finder'} onPick={(files) => void start(files, false)}>
          <i /><i /><i /><i />
          <CoffeePicture look={look.process ? look : SAMPLE} size="m" />
          <span className="button primary"><Icon name="camera" />Take or pick a photo</span>
        </PickPhoto>
      )}
      {!photo && !busy && <p className="hint">Your phone reads the text itself, so the photo stays on it.{first && ' The first time, it downloads about 10 MB for that.'}</p>}
      {busy && (
        <div className="reading">
          <p role="status">{BUSY[busy]}</p>
          <button type="button" className="button small" onClick={() => { stop(); if (busy !== 'claude') onPhoto(null); setShown((s) => (busy === 'claude' ? { ...s, busy: null } : START)); }}>Stop</button>
          <i key={busy} className={share === null ? 'how-far unknown' : 'how-far'} style={{ '--share': share ?? 0 } as CSSProperties} />
        </div>
      )}
      {busy === 'claude' && said.length > 0 && <ul className="said">{said.map((line, i) => <Said key={i} line={line} />)}</ul>}
      {problem?.is === 'no text' && <Banner tone="warn"><strong>No text found.</strong><span>Go closer, hold the label flat, and keep your own shadow off it.</span></Banner>}
      {problem?.is === 'words' && <Banner tone="warn"><strong>Claude couldn't read the bag.</strong><span>{problem.words}</span></Banner>}
      {problem?.is === 'claude' && (
        <>
          <ClaudeTrouble problem={problem.error} />
          <div className="buttons">
            <button type="button" className="button small" onClick={() => void askClaude()}>Try again</button>
            <button type="button" className="button small" onClick={onAsk}>Ask in the Claude app</button>
          </div>
        </>
      )}
      {problem?.is === 'reader' && (
        <Banner tone="warn">
          <strong>{{ download: "The text reader couldn't be downloaded.", photo: "This file couldn't be opened as a photo." }[problem.error.why as string] ?? "This phone couldn't start the text reader."}</strong>
          <span>{problem.error.why === 'download' ? 'It needs the internet the first time.' : problem.error.why === 'photo' ? 'Please pick another one.' : 'You can copy the text yourself: open the photo in Photos, hold your finger on the text, tap Copy All, and paste it below.'}</span>
          {problem.error.why !== 'photo' && (
            <div className="buttons">
              <button type="button" className="button small" onClick={problem.again}>Try again</button>
              <button type="button" className="button small" onClick={() => void askClaude()}>Ask Claude</button>
            </div>
          )}
          <Technical error={problem.error.cause instanceof Error ? problem.error.cause : new Error(String(problem.error.cause ?? problem.error.why))} />
        </Banner>
      )}
      {busy !== 'claude' && children}
      {photo && !busy && (
        <div className="buttons">
          {children && <PickPhoto className="button small" onPick={(files) => void start(files, true)}><Icon name="more" />Other side</PickPhoto>}
          <PickPhoto className="button small" onPick={(files) => void start(files, false)}><Icon name="camera" />New photo</PickPhoto>
        </div>
      )}
      {photo && !busy && (!problem || problem.is === 'no text') && <button type="button" className="link ask-instead" onClick={() => void askClaude()}>Something wrong? Ask Claude to read it</button>}
    </div>
  );
}

const LINE = /^([A-Z][A-Za-z ]*): *(.+)$/m; // the form that labelQuestion asks for
function Said({ line }: { line: string }) {
  const [, name, value] = LINE.exec(line) ?? [null, null, line];
  return <li>{name && <span>{name}</span>}<strong>{value}</strong></li>;
}
