import { useMemo, type CSSProperties } from 'react';
import type { Data } from '../app/data';
import { insights, type FindingPicture } from '../app/insights';
import { ROAST, sentence } from '../app/words';
import { Heading } from './bits';
import { onSight } from './seen';

// What K's log says, from src/app/insights.ts: a sentence, a small picture, and how
// much is behind it. The sentence says it all, so VoiceOver skips the pictures.
export function Findings({ data, now }: { data: Data; now: Date }) {
  const found = useMemo(() => insights(data, now), [data, now]);
  return (
    <section className="card findings">
      <Heading icon="learn">What your log says</Heading>
      <p className="hint">{found.length ? 'From everything you logged so far. It\'s only for you to know: your recipes don\'t change by it.' : 'Here the app tells you what it finds in your shots, such as how many a new bag takes you. It needs a few more of them first.'}</p>
      {found.length > 0 && (
        <ul>
          {found.map((f) => <li key={f.id} ref={onSight}><p>{sentence(f.says)}</p><Drawn picture={f.picture} /><p className="hint">{f.from}</p></li>)}
        </ul>
      )}
    </section>
  );
}

const at = (part: number) => ({ '--at': part }) as CSSProperties; // when it comes, from the left to the right
const WIDE = 320;
const MANY = 14; // bags beside each other
const FEELS = ['balanced', '', 'sour', 'bitter']; // from the ground up, as feel() in words.ts says it
const Ends = ({ from, to }: { from: string; to: string }) => <p className="finding-ends"><span>{from}</span><span>{to}</span></p>;

function Drawn({ picture: p }: { picture: FindingPicture }) {
  if (p.what === 'bags') {
    const bags = p.bags.slice(-MANY);
    const high = Math.max(...bags);
    const apart = Math.min(14, 64 / Math.max(1, high - 1));
    const height = 16 + (high - 1) * apart;
    return (
      <div className="finding-picture" aria-hidden="true">
        <svg viewBox={`0 0 ${WIDE} ${height}`}>
          {bags.flatMap((n, i) => Array.from({ length: n }, (_, k) => <circle key={`${i} ${k}`} style={at(i / bags.length)} className={k === n - 1 ? 'balanced' : 'tried'} cx={((i + 0.5) * WIDE) / bags.length} cy={height - 8 - k * apart} r={k === n - 1 ? 7 : Math.min(5, apart / 2 - 0.5)} />))}
        </svg>
        <Ends from="first bag" to="latest bag" />
      </div>
    );
  }
  if (p.what === 'days') {
    const last = Math.max(p.last, 7);
    const x = (day: number) => 9 + (day / last) * (WIDE - 18);
    // A column for each day, a part of it for each taste, and a shot is as high as wide
    // as long as there are few.
    const columns = Array.from({ length: last + 1 }, (_, day) => FEELS.map((feel) => p.shots.filter((s) => s.day === day && s.feel === feel).length));
    const most = Math.max(...columns.map((parts) => parts.reduce((a, b) => a + b)));
    const shot = Math.min(11, 60 / most);
    const height = most * shot + 8;
    const good = p.shots.filter((s) => s.feel === 'balanced').map((s) => s.day);
    const from = x(Math.min(...good)) - 9;
    return (
      <div className="finding-picture" aria-hidden="true">
        <svg viewBox={`0 0 ${WIDE} ${height}`}>
          <rect className="span" x={from} width={x(Math.max(...good)) + 9 - from} height={height} rx="8" />
          {columns.map((parts, day) => parts.map((n, i) => n > 0 && (
            <rect key={`${day} ${i}`} style={at(day / last)} className={FEELS[i] || 'tried'} x={x(day) - 5} width="10" y={height - 4 - parts.slice(0, i + 1).reduce((a, b) => a + b) * shot} height={n * shot - 1.5} rx={Math.min(4, (n * shot - 1.5) / 2)} />
          )))}
        </svg>
        <Ends from="roasted" to={`day ${last}`} />
      </div>
    );
  }
  if (p.what === 'ratio') {
    const all = p.roasts.flatMap((r) => [r.ratio, r.app]);
    const [low, high] = [Math.min(...all) - 0.3, Math.max(...all) + 0.3];
    const at = (r: number) => `${((r - low) / (high - low)) * 100}%`;
    return (
      <div className="liked" aria-hidden={p.roasts.length === 1}>
        <dl>
          {p.roasts.map((r) => (
            <div key={r.roast}>
              <dt>{ROAST[r.roast]}</dt>
              <dd><span className="liked-line" aria-hidden="true"><i className="app" style={{ left: at(r.app) }} /><i className="you" style={{ left: at(r.ratio), '--from': (r.app - r.ratio) / (high - low) } as CSSProperties} /></span><b className="figure">1:{r.ratio.toFixed(1)}</b><span className="visually-hidden">, the app starts at 1:{r.app.toFixed(1)}</span></dd>
            </div>
          ))}
        </dl>
        <p className="liked-key" aria-hidden="true"><i className="you" />you<i className="app" />the app</p>
      </div>
    );
  }
  return p.what === 'step'
    ? <Bars rows={[['your last shot', p.time], ['a step finer', p.time + p.seconds]]} />
    : <Bars rows={[['first shot', p.next + p.gap], ['next one', p.next]]} />;
}

// Two times under each other. The part that only the longer one has stands out.
function Bars({ rows }: { rows: [string, number][] }) {
  const times = rows.map(([, s]) => s);
  const [least, most] = [Math.min(...times), Math.max(...times)];
  return (
    <div className="time-bars" aria-hidden="true">
      {rows.map(([name, s]) => <p key={name}><span>{name}</span><i style={{ '--part': s / most, '--same': least / s } as CSSProperties} /><b className="figure">{Math.round(s * 2) / 2}{'\u00a0'}s</b></p>)}
    </div>
  );
}
