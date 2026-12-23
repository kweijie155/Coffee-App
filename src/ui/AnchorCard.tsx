import { useState, type ReactNode } from 'react';
import { saveAnchor, saveFilterAnchor } from '../app/actions';
import type { Data } from '../app/data';
import { filterAnchorFrom, normalised } from '../app/filterLearning';
import { anchorFrom } from '../app/learning';
import { bagTitle, dial, FEED, FLUSH, PAPER, PROCESS, ROAST } from '../app/words';
import type { Process } from '../engine';
import { localDate, longDate, shortDate } from '../lib/dates';
import type { Anchor, Brew, FilterAnchor, Shot } from '../storage/types';
import { Fact, Heading } from './bits';
import type { IconName } from './Icon';

const BAND = { low: 'Low altitude', medium: 'Medium altitude', high: 'High altitude' };
const day = (iso: string) => localDate(new Date(iso));

// Which coffee and day an anchor comes from, in a line.
export function anchorSource(a: Anchor | FilterAnchor, data: Data): string {
  const bag = data.bags.find((b) => b.id === a.bag_id);
  return `${bagTitle(bag && data.beans.get(bag.bean_id), data.roasters)}, ${shortDate(day(a.kind === 'filter' ? a.brew_at : a.shot_at))}`;
}

type Row = [IconName, string, string];
const Facts = ({ rows }: { rows: Row[] }) => <dl className="facts">{rows.map(([icon, name, value]) => <Fact key={name} icon={icon} name={name}>{value}</Fact>)}</dl>;

// What both kinds of anchor say about the coffee.
const coffeeRows = (a: Anchor | FilterAnchor, data: Data): Row[] => [
  ['bags', 'Coffee', anchorSource(a, data)],
  ['flame', 'Roast level', `${ROAST[a.context.roast_class]} (${Math.round(a.context.roast_confidence * 100)}% sure)`],
  ['drop', 'Process', a.context.process ? PROCESS[a.context.process as Process] : 'Not known'],
  ['mountain', 'Grown at', a.context.altitude_band ? BAND[a.context.altitude_band] : 'Not known'],
];
const rpmRow = (rpm: number | null): Row => ['grinder', 'Grinder RPM', rpm === null ? 'Not recorded' : String(rpm)];

// Everything saved with an anchor (anchor_context in espresso_rules.json).
export function AnchorFacts({ anchor: a, data }: { anchor: Anchor; data: Data }) {
  const c = a.context;
  const basket = c.basket_id === null ? 'Not recorded' : c.basket_id === data.settings.basket_id ? 'Your current basket' : 'An earlier basket';
  return (
    <Facts
      rows={[
        ...coffeeRows(a, data),
        ['bean', 'Species', `${c.species.join(', ')}${c.decaf ? ', decaf' : ''}`],
        ['hourglass', 'Beans', `${c.frozen ? 'Ground from frozen' : 'Room temperature'}, ${c.effective_age_days} days old in your climate`],
        ['hopper', 'Feeding', FEED[c.feed_method]],
        rpmRow(c.rpm),
        ['scale', 'Dose', `${c.dose_g} g`],
        ['basket', 'Basket', `${basket}, ${c.puck_screen ? 'with a puck screen' : 'no puck screen'}`],
        ['machine', 'Machine', `Preset ${c.preset}, ${FLUSH[c.flush_level].toLowerCase()} flush level, ${c.flow_control === 'none' ? 'no flow control' : c.flow_control}`],
      ]}
    />
  );
}

export function FilterAnchorFacts({ anchor: a, data }: { anchor: FilterAnchor; data: Data }) {
  const c = a.context;
  return (
    <Facts
      rows={[
        ...coffeeRows(a, data),
        ['paper', 'Paper', PAPER[a.filter_paper] ?? a.filter_paper],
        rpmRow(c.rpm),
        ['book', 'Recipe', `${c.dose_g} g of coffee, ${c.water_g} g of water at ${c.water_temp_c} °C`],
        ['anchor', 'For other coffees', `Counts as ${normalised(a, data.rules).toFixed(2)}, without what this coffee and your brewer add`],
      ]}
    />
  );
}

// The question that turns a balanced shot or brew into the grinder's starting
// point. K always decides (SPEC section 7). asks: false where the page has the
// buttons in the bar at the bottom.
function Offer({ setting, kind, what, at, facts, save, onSaved, asks = true, children }: { setting: number; kind: string; what: string; at: string; facts: ReactNode; save: () => Promise<void>; onSaved?: () => void; asks?: boolean; children?: ReactNode }) {
  const [saving, setSaving] = useState(false);
  return (
    <section className="card anchor-offer">
      <Heading icon="anchor">Save {dial(setting)} as your {kind} anchor?</Heading>
      <p>This {what} was balanced, so it can be the setting your grinder starts from. Every new coffee is then worked out from it, instead of from a guess.</p>
      <details className="help">
        <summary>What gets saved with it</summary>
        <p>From {longDate(day(at))}. New coffees are compared with this one.</p>
        {facts}
      </details>
      {asks && (
        <div className="buttons">
          <button type="button" className="button primary" disabled={saving} onClick={() => { setSaving(true); void save().then(onSaved); }}>Save {dial(setting)} as my anchor</button>
          {children}
        </div>
      )}
    </section>
  );
}

type OfferProps = { data: Data; onSaved?: () => void; asks?: boolean; children?: ReactNode };

export function AnchorCard({ shot, data, ...rest }: { shot: Shot } & OfferProps) {
  const preview = anchorFrom(shot, data, 'preview', new Date(shot.timestamp));
  return <Offer setting={shot.grind_setting} kind="grinder" what="shot" at={shot.timestamp} facts={<AnchorFacts anchor={preview} data={data} />} save={() => saveAnchor(shot, data)} {...rest} />;
}

export function FilterAnchorCard({ brew, data, ...rest }: { brew: Brew } & OfferProps) {
  const preview = filterAnchorFrom(brew, data, 'preview', new Date(brew.timestamp));
  return <Offer setting={brew.grind_setting} kind="filter" what="brew" at={brew.timestamp} facts={<FilterAnchorFacts anchor={preview} data={data} />} save={() => saveFilterAnchor(brew, data)} {...rest} />;
}
