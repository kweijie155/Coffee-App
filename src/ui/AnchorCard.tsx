import { useState, type ReactNode } from 'react';
import { saveAnchor } from '../app/actions';
import type { Data } from '../app/data';
import { anchorFrom } from '../app/learning';
import { bagTitle, FEED, FLUSH, PROCESS_SHORT, ROAST } from '../app/words';
import type { Process } from '../engine';
import { localDate, longDate, shortDate } from '../lib/dates';
import type { Anchor, Shot } from '../storage/types';

const BAND = { low: 'Low altitude', medium: 'Medium altitude', high: 'High altitude' };
const day = (iso: string) => localDate(new Date(iso));

// Which coffee and day an anchor comes from, in a line.
export function anchorSource(a: Anchor, data: Data): string {
  const bag = data.bags.find((b) => b.id === a.bag_id);
  return `${bagTitle(bag && data.beans.get(bag.bean_id), data.roasters)}, ${shortDate(day(a.shot_at))}`;
}

// Everything saved with an anchor (anchor_context in espresso_rules.json).
export function AnchorFacts({ anchor: a, data }: { anchor: Anchor; data: Data }) {
  const c = a.context;
  const basket = c.basket_id === null ? 'Not recorded' : c.basket_id === data.settings.basket_id ? 'Your current basket' : 'An earlier basket';
  const rows: [string, string][] = [
    ['Coffee', anchorSource(a, data)],
    ['Roast level', `${ROAST[c.roast_class]} (${Math.round(c.roast_confidence * 100)}% sure)`],
    ['Process', c.process ? PROCESS_SHORT[c.process as Process] : 'Not known'],
    ['Grown at', c.altitude_band ? BAND[c.altitude_band] : 'Not known'],
    ['Species', `${c.species.join(', ')}${c.decaf ? ', decaf' : ''}`],
    ['Beans', `${c.frozen ? 'Ground from frozen' : 'Room temperature'}, ${c.effective_age_days} days old in your climate`],
    ['Feeding', FEED[c.feed_method]],
    ['Grinder RPM', c.rpm === null ? 'Not recorded' : String(c.rpm)],
    ['Dose', `${c.dose_g} g`],
    ['Basket', `${basket}, ${c.puck_screen ? 'with a puck screen' : 'no puck screen'}`],
    ['Machine', `Preset ${c.preset}, ${FLUSH[c.flush_level].toLowerCase()} flush level, ${c.flow_control === 'none' ? 'no flow control' : c.flow_control}`],
  ];
  return <dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

// The question that turns a balanced shot into the grinder's starting point. K
// always decides (SPEC section 7).
export function AnchorCard({ shot, data, onSaved, children }: { shot: Shot; data: Data; onSaved?: () => void; children?: ReactNode }) {
  const [saving, setSaving] = useState(false);
  const preview = anchorFrom(shot, data, 'preview', new Date(shot.timestamp));
  return (
    <section className="card anchor-offer">
      <h2>Save {shot.grind_setting} as your grinder anchor?</h2>
      <p>This shot was balanced, so it can be the setting your grinder starts from. Every new coffee is then worked out from it, instead of from a guess.</p>
      <details className="help">
        <summary>What gets saved with it</summary>
        <p>From {longDate(day(shot.timestamp))}. New coffees are compared with this one.</p>
        <AnchorFacts anchor={preview} data={data} />
      </details>
      <div className="buttons">
        <button type="button" className="button primary" disabled={saving} onClick={() => { setSaving(true); void saveAnchor(shot, data).then(onSaved); }}>Save {shot.grind_setting} as my anchor</button>
        {children}
      </div>
    </section>
  );
}
