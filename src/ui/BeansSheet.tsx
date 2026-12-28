import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { guessRoast } from '../app/actions';
import type { Data, Undo } from '../app/data';
import { aboutShade, apart, lightToDark, placeOf, SHADES, type Shade } from '../app/lightToDark';
import { setBeansPhoto, useBeansPhoto } from '../app/photo';
import { bagNames, ROAST } from '../app/words';
import type { BeansSeen } from '../reader/beans';
import { removeBeansPhoto, saveBeansPhoto } from '../storage/photos';
import type { Bag, Bean } from '../storage/types';
import { Banner, Technical } from './bits';
import { BeansDish } from './BeansDish';
import { HOW, TRY, WHY } from './BeansGuess';
import { Icon } from './Icon';
import { ChoosePhoto, TakePhoto } from './PickPhoto';
import { Sheet } from './Sheet';

// The photo of the beans, how dark they are, and where they are among K's others.
export function BeansSheet({ bean, bag, data, open, onClose, onRemoved }: { bean: Bean; bag: Bag; data: Data; open: boolean; onClose: () => void; onRemoved: (undo: Undo) => void }) {
  const { src } = useBeansPhoto(bean);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<BeansSeen | null>(null); // in the photo K has just taken
  const [failed, setFailed] = useState<Error | null>(null);
  const row = lightToDark(data.beans.values());
  const about = aboutShade(bean, row, (b) => bagNames(b, data.roasters).coffee);

  async function take([file]: File[]) {
    setBusy(true);
    setFailed(null);
    await setBeansPhoto(bean.id, file).then(setSeen, setFailed);
    setBusy(false);
  }
  async function remove() {
    onClose();
    const removed = await removeBeansPhoto(bean.id);
    if (removed) onRemoved({ text: 'Photo removed', run: () => void saveBeansPhoto(bean.id, removed, new Date()) });
  }

  return (
    <Sheet title="Photo of the beans" open={open} onClose={onClose}>
      {src && <img className="photo-large beans" src={src} alt="Your photo of the beans" />}
      <div className={src ? undefined : 'beans-how'}>
        {!src && <BeansDish bean={bean} size="l" />}
        <div className="beans-say" aria-live="polite">
          {about ? <><p><strong>{about.looks}</strong> {about.beside}</p><p className="hint">A photo tells this only roughly.</p></>
            : src ? <p><strong>The app couldn't tell how dark they are.</strong> {seen && 'problem' in seen ? TRY[seen.problem] : HOW}</p>
              : <><p><strong>{HOW}</strong></p><p>{WHY}</p></>}
        </div>
      </div>
      {about?.use && <button type="button" className="button wide" onClick={() => void guessRoast(data, bean, about.use!)}>Use {ROAST[about.use].toLowerCase()} for the recipe</button>}
      {failed && <Banner tone="warn"><strong>That photo couldn't be kept.</strong><span>Try it again, or pick another one.</span><Technical error={failed} /></Banner>}
      {about && <Scale row={row} mine={row.find((s) => s.bean.id === bean.id)!} />}
      {about && row.length > 1 && <Row row={row} mine={bean.id} data={data} bagId={bag.id} />}
      <div className="buttons">
        {about ? <ChoosePhoto busy={busy} onPick={(files) => void take(files)}><Icon name="camera" />New photo</ChoosePhoto> : (
          <>
            <TakePhoto className="button primary" busy={busy} onPick={(files) => void take(files)} />
            <ChoosePhoto busy={busy} onPick={(files) => void take(files)} />
          </>
        )}
        {src && <button type="button" className="button" onClick={() => void remove()}><Icon name="remove" />Remove</button>}
      </div>
    </Sheet>
  );
}

// From light to dark, with this coffee on it and a dot for each of the others.
const Scale = ({ row, mine }: { row: Shade[]; mine: Shade }) => (
  <div className="shades" role="img" aria-label={`From light to dark: ${ROAST[mine.roast].toLowerCase()}.`}>
    <div className="shades-bar">
      {row.filter((s) => s !== mine).map((s) => <i key={s.bean.id} style={{ '--at': placeOf(s.light) } as CSSProperties} />)}
      <span className="shades-mine" style={{ '--at': placeOf(mine.light) } as CSSProperties}><BeansDish bean={mine.bean} size="s" /></span>
    </div>
    <div className="shades-names" aria-hidden="true">{SHADES.map((r) => <span key={r} className={r === mine.roast ? 'on' : undefined}>{ROAST[r]}</span>)}</div>
  </div>
);

// Every coffee with a photo of its beans, side by side.
function Row({ row, mine, data, bagId }: { row: Shade[]; mine: string; data: Data; bagId: string }) {
  const bagOf = (id: string) => (id === mine ? bagId : data.bags.find((b) => b.bean_id === id)?.id);
  return (
    <section className="shade-row">
      <h3>Your coffees, light to dark</h3>
      <ol>
        {row.map(({ bean, printed }) => (
          <li key={bean.id}>
            <Link to={`/bags/${bagOf(bean.id)}`} aria-current={bean.id === mine || undefined}>
              <BeansDish bean={bean} />
              <strong>{bagNames(bean, data.roasters).coffee}</strong>
              <span>{ROAST[bean.roast_class_resolved]}{!printed && ', a guess'}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
