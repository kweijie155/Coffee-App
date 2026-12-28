import type { CSSProperties, ReactNode } from 'react';
import { isShot, type Line } from '../app/collection';
import { clock, dial, feel, tasteLine } from '../app/words';
import { Icon } from './Icon';

// The shot or the brew that worked, else the last one K tried, as a ticket: the grind
// is on the part to tear off, the rest beside it. tone: the colour of the coffee, from
// toneStyle. children: the button. All of the ticket is that button's to tap.
export function Ticket({ line: { kind, entry: e, dialed }, tone, children }: { line: Line; tone: CSSProperties; children?: ReactNode }) {
  const name = kind === 'espresso' ? 'Espresso' : 'Filter';
  const figures: [string, string][] = !e ? [] : isShot(e)
    ? [['in', `${e.dose_g} g`], ['out', `${e.yield_g} g`], ['time', `${e.time_s} s`], ['preset', String(e.tca_preset)]]
    : [['coffee', `${e.dose_g} g`], ['water', `${e.water_g} g`], ['time', e.total_time_s === null ? 'not timed' : clock(e.total_time_s)], ['heat', `${e.water_temp_c} °C`]];
  return (
    <article className={e ? 'ticket' : 'ticket blank'}>
      <div className="stub toned" style={tone}>
        <h2><Icon name={kind} />{name}</h2>
        {e && <p><b className="figure">{dial(e.grind_setting)}</b> <span>grind</span></p>}
      </div>
      <div className="ticket-rest">
        {e && <dl>{figures.map(([what, value]) => <div key={what}><dt>{what}</dt><dd className="figure">{value.replace(' ', '\u00a0')}</dd></div>)}</dl>}
        <div className="ticket-foot">
          <p>{e ? <><i className={`bead ${feel(e.taste)}`} aria-hidden="true" />{dialed ? 'Dialed in' : tasteLine(e.taste)}</> : 'Not tried yet'}</p>
          {children}
        </div>
      </div>
    </article>
  );
}
