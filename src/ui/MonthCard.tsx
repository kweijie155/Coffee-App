import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { Data } from '../app/data';
import { cupsOn, monthName, recap } from '../app/recap';
import { toneOf, toneStyle } from '../app/tone';
import { localDate } from '../lib/dates';
import { Icon } from './Icon';
import { onSight } from './seen';

const APART = 12;

// On top of History: the running month, small. A bean for each day with coffee, larger
// for more cups. It leads to the month's own page.
export function MonthCard({ data, now }: { data: Data; now: Date }) {
  const month = localDate(now).slice(0, 7);
  const r = useMemo(() => recap(data, month, now), [data, month, now]);
  const starts = new Date(`${month}-01T12:00`).getDay();
  const rows = Math.ceil((starts + r.days.length) / 7);
  const bean = r.coffee?.bean;
  return (
    <Link className={bean ? 'month-card toned' : 'month-card'} style={bean && toneStyle(toneOf(bean))} to={`/history/${month}`} data-card={month}>
      <svg ref={onSight} viewBox={`0 0 ${7 * APART} ${rows * APART}`} aria-hidden="true">
        {r.days.map(({ date, cups, bean: coffee }, i) => {
          const [x, y] = [((starts + i) % 7 + 0.5) * APART, (Math.floor((starts + i) / 7) + 0.5) * APART];
          const size = Math.min(cups ?? 0, 3);
          return size && coffee ? <g key={date} data-roast={coffee.roast_class_resolved} style={{ '--at': i / r.days.length, '--fall': `${-APART - y}px` } as CSSProperties} transform={`translate(${x} ${y}) rotate(38) scale(${0.5 + size * 0.17})`}><ellipse rx={4.6} ry={6.4} /><path d="M0-6.2c-2.2 2.6 2.2 3.6 0 6.2s-2.2 3.6 0 6.2" /></g> : <circle key={date} className={cups === null ? 'to-come' : undefined} cx={x} cy={y} r="1.1" />;
        })}
      </svg>
      <span className="row-main">
        <strong>{monthName(month)} so far</strong>
        <span>{r.cups ? cupsOn(r) : 'No cup yet'}</span>
        {r.cups > 0 && <span>{r.balanced} balanced</span>}
      </span>
      <Icon name="next" />
    </Link>
  );
}
