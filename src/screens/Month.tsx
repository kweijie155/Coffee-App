import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { beanLook } from '../app/beanLook';
import { useData, useNow } from '../app/data';
import { handOver } from '../app/device';
import { usePhoto } from '../app/photo';
import { pictureOf } from '../app/picture';
import { poster } from '../app/poster';
import { around, inWords, monthName, monthsWith, recap } from '../app/recap';
import { bagNames } from '../app/words';
import { localDate } from '../lib/dates';
import type { Bean } from '../storage/types';
import { Page, Technical } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { Findings } from '../ui/Findings';
import { Icon } from '../ui/Icon';
import { Poster } from '../ui/Poster';
import { onSight } from '../ui/seen';

const NO_COFFEE = { id: '' };

// One month: its poster, to share as a picture, the coffees K had, and for the running
// month what the whole log says.
export function Month() {
  const { month = '' } = useParams();
  const now = useNow(60_000);
  const there = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= localDate(now);
  return there ? <OneMonth month={month} now={now} /> : <Navigate to="/history" replace />;
}

function OneMonth({ month, now }: { month: string; now: Date }) {
  const data = useData();
  const navigate = useNavigate();
  const months = monthsWith([...data.shots, ...data.brews], now);
  const r = useMemo(() => recap(data, month, now), [data, month, now]);
  const best = r.coffee?.bean ?? null;
  const name = bagNames(best ?? undefined, data.roasters);
  const { src, waiting } = usePhoto(best ?? NO_COFFEE);
  const marks = useMemo(() => poster(r, name, waiting || src !== null), [r, name.coffee, name.roaster, waiting, src]);
  const { before, after } = around(months, month);
  const title = `${monthName(month)} ${month.slice(0, 4)}`;
  const bagOf = (bean: Bean) => data.bags.find((b) => b.bean_id === bean.id)?.id;
  const go = (to: string | null, icon: 'back' | 'next', where: string) => (
    <button type="button" className="icon-button" disabled={!to} aria-label={to ? `${monthName(to)}, the month ${where}` : `No month ${where}`} onClick={() => navigate(`/history/${to}`, { replace: true })}><Icon name={icon} /></button>
  );
  return (
    <Page title={title} back={true} className="month-page" action={<div className="month-steps">{go(before, 'back', 'before')}{go(after, 'next', 'after')}</div>}>
      <Shared key={month} month={month} marks={marks} bean={best} photo={src} waiting={waiting} words={inWords(r, name.coffee)} file={`coffee-${month}.png`} title={title} empty={!r.cups} />
      {r.all.length > 0 && (
        <section key={`coffees ${month}`}>
          <h2 className="list-head">{r.coffees === 1 ? 'Your coffee' : 'Your coffees'} in {monthName(month)}</h2>
          <ul className="list" ref={onSight}>
            {r.all.map(({ bean, cups, balanced }) => {
              const to = bagOf(bean);
              const row = (
                <>
                  <CoffeePicture look={beanLook(bean)} />
                  <span className="row-main"><strong className="two-lines">{bagNames(bean, data.roasters).coffee}</strong><span className="row-note">{balanced} balanced</span></span>
                  <span className="row-figure"><span className="figure">{cups}</span><small>{cups === 1 ? 'cup' : 'cups'}</small></span>
                </>
              );
              return <li key={bean.id}>{to ? <Link to={`/bags/${to}`}>{row}<Icon name="next" /></Link> : <div>{row}</div>}</li>;
            })}
          </ul>
        </section>
      )}
      {r.running && <Findings data={data} now={now} />}
    </Page>
  );
}

// The poster with its button. The picture is made as soon as the poster stands, because
// the iPhone opens its share sheet only right after the tap.
function Shared({ month, marks, bean, photo, waiting, words, file: name, title, empty }: { month: string; marks: ReturnType<typeof poster>; bean: Bean | null; photo: string | null; waiting: boolean; words: string; file: string; title: string; empty: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const made = useRef<Promise<File>>(undefined);
  const [failed, setFailed] = useState<Error | null>(null);
  useEffect(() => {
    if (empty || waiting) return;
    const make = () => {
      made.current = pictureOf(svg.current!, marks, photo, name);
      made.current.catch(() => {}); // told when K taps Share
    };
    make();
    const night = matchMedia('(prefers-color-scheme: dark)');
    night.addEventListener('change', make); // it has other colours then
    return () => night.removeEventListener('change', make);
  }, [marks, photo, waiting, name, empty]);
  async function share() {
    setFailed(null);
    try {
      await handOver(await (made.current ??= pictureOf(svg.current!, marks, photo, name)));
    } catch (e) {
      made.current = undefined; // another tap tries again
      setFailed(e as Error);
    }
  }
  return (
    <section className="month-sheet" data-card={month} ref={onSight}>
      <Poster ref={svg} marks={marks} bean={bean} photo={photo} words={words} />
      {!empty && (
        <>
          <p className="hint">A larger bean means more cups that day, and its colour is the roast.</p>
          <button type="button" className="button primary wide" aria-label={`Share ${title} as a picture`} onClick={() => void share()}><Icon name="share" />Share as a picture</button>
        </>
      )}
      {failed && <div className="error-text" role="alert"><p>The picture couldn't be made. Tap Share again.</p><Technical error={failed} /></div>}
    </section>
  );
}
