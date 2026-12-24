import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { calm } from '../app/device';
import { recipesIn } from '../claude/search';
import { pageAt, siteOf, type Page, type Progress } from '../claude/stream';
import { ReadRecipes } from './ReadRecipes';
import { Notebook, Pages } from './Scenes';

const NEXT_MS = 420; // how long a page stays under the glass

// What Claude is doing while it looks for recipes: the pages it finds go by, the ones
// it reads stay in a list, and the recipes come in as it writes them down.
export function Searching({ progress, onStop }: { progress: Progress; onStop: () => void }) {
  const { doing, pages, text } = progress;
  const writing = doing.step === 'writing';
  const opening = doing.step === 'opening' ? pageAt(pages, doing.page.url) : undefined;
  // The last one isn't whole yet.
  const written = useMemo(() => (writing ? recipesIn({ text, pages }).slice(0, -1) : []), [writing, text, pages]);
  const [what, more] = {
    thinking: ['Thinking', pages.length === 0 ? 'This takes a minute or two. Keep the app open.' : ''],
    searching: ['Searching the web', doing.step === 'searching' && doing.words],
    opening: ['Reading a page', doing.step === 'opening' && doing.page.name],
    writing: ['Writing down what it found', ''],
  }[doing.step];
  return (
    <div className="searching">
      {writing ? <Notebook busy /> : pages.length === 0 ? <Pages busy /> : <GoingBy pages={pages} opening={opening} />}
      <div className="reading">
        <p role="status">{what}{more && <small>{more}</small>}</p>
        <button type="button" className="button small" onClick={onStop}>Stop</button>
      </div>
      {!writing && pages.some((p) => p.opened) && (
        <ul className="pages-read">
          {pages.filter((p) => p.opened).map((p) => (
            <li key={p.url}>
              <svg className="ask-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.6 3.6 7.4-8" pathLength="1" /></svg>
              <span>{p.name}{p.name !== siteOf(p.url) && <small>{siteOf(p.url)}</small>}</span>
            </li>
          ))}
        </ul>
      )}
      {written.length > 0 && <div className="read-recipes"><ReadRecipes recipes={written} /></div>}
    </div>
  );
}

// The pages in a row, one after the other under the glass. The one Claude opens is
// brought back and stays there.
function GoingBy({ pages, opening }: { pages: Page[]; opening: Page | undefined }) {
  const [at, setAt] = useState(0);
  const last = pages.length - 1;
  const open = opening ? pages.indexOf(opening) : -1;
  useEffect(() => {
    if (open >= 0) setAt(open);
    else if (at < last) {
      const id = setTimeout(() => setAt(calm() ? last : at + 1), NEXT_MS);
      return () => clearTimeout(id);
    }
  }, [at, last, open]);
  return (
    <div className="reel" aria-hidden="true">
      <div className="reel-row" style={{ '--at': at } as CSSProperties}>
        {pages.map((p, i) => {
          const site = siteOf(p.url);
          return (
            <div key={p.url} className="leaf-page" data-now={i === at || undefined} style={{ '--hue': hueOf(site) } as CSSProperties}>
              <b>{site[0].toUpperCase()}</b>
              <span>{site.split('.').map((part, n) => <Fragment key={n}>{n > 0 && <><wbr />.</>}{part}</Fragment>)}</span>
              <i /><i /><i />
              {p.opened && <svg className="leaf-tick" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" /><path d="M6.5 12.5l3.6 3.6 7.4-8" pathLength="1" /></svg>}
            </div>
          );
        })}
      </div>
      <svg className="reel-glass" viewBox="0 0 64 64"><path className="looks-hand" d="M43 43l15 15" /><circle className="looks-glass" cx="27" cy="27" r="21" /><path className="glass gleam" d="M14 21a15 15 0 0 1 9-8" /></svg>
    </div>
  );
}

// Each site has its own colour, always the same one.
const hueOf = (site: string) => [...site].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
