import type { CSSProperties, ReactNode } from 'react';
import { isShot, type Line } from '../app/collection';
import type { LogEntry } from '../app/log';
import { clock, dial, feel, KIND, tasteLine } from '../app/words';
import { haunt, leave } from './ghost';
import { Icon } from './Icon';
import { ShareButton } from './ShareButton';

// The shot or the brew that worked, else the last one K tried, as a ticket: the grind
// is on the part to tear off, the rest beside it. tone: the colour of the coffee, from
// toneStyle. children: the button. All of the ticket is that button's to tap, but for
// share, in the corner of a ticket that worked: its text for somebody else.
export function Ticket({ line: { kind, entry: e, dialed }, tone, share, children }: { line: Line; tone: CSSProperties; share: (entry: LogEntry) => string; children?: ReactNode }) {
  const figures: [string, string][] = !e ? [] : isShot(e)
    ? [['in', `${e.dose_g} g`], ['out', `${e.yield_g} g`], ['time', `${e.time_s} s`], ['preset', String(e.tca_preset)]]
    : [['coffee', `${e.dose_g} g`], ['water', `${e.water_g} g`], ['time', e.total_time_s === null ? 'not timed' : clock(e.total_time_s)], ['heat', `${e.water_temp_c} °C`]];
  return (
    <article className={e ? 'ticket' : 'ticket blank'} style={tone}>
      <div className="stub toned">
        <h2><Icon name={kind} />{KIND[kind]}</h2>
        {e && <p><b className="figure">{dial(e.grind_setting)}</b> <span>grind</span></p>}
        {e && dialed && <ShareButton small text={() => share(e)} what={`this ${kind} recipe`} />}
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

// K uses it: the stub is torn off, and falls while Dial in comes up. button: the ticket's.
export function tearOff(button: Element): void {
  const ticket = button.closest<HTMLElement>('.ticket')!;
  const stub = ticket.querySelector<HTMLElement>('.stub')!;
  const torn = leave(stub, 'torn');
  if (!torn) return;
  torn.style.cssText = ticket.style.cssText;
  haunt(document.body, torn);
}
