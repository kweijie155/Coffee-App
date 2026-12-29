import { describe, expect, it } from 'vitest';
import type { Shot } from '../storage/types';
import { bean, logData, shot } from '../storage/testData';
import { HEIGHT, poster, WIDTH, wrap, type Mark } from './poster';
import { recap } from './recap';

const now = new Date(2026, 11, 22, 9, 30);
const pull = (day: number, i = 0, changes: Partial<Shot> = {}) => shot({ id: `${day}-${i}`, timestamp: new Date(2026, 11, day, 8, i).toISOString(), ...changes });
const draw = (shots: Shot[], month = '2026-12', name = { coffee: 'Kochere', roaster: 'Test Roaster' }) => poster(recap(logData({ shots }), month, now), name);
const texts = (marks: Mark[]) => marks.flatMap((m) => ('text' in m ? [m.text] : []));
const beans = (marks: Mark[]) => marks.filter((m) => m.look === 'bean-lit' && m.day !== undefined);

describe('the poster of a month', () => {
  it('says the month, the cups, the facts and the coffee of the month', () => {
    const said = texts(draw([1, 2, 3].map((d) => pull(d))));
    expect(said).toEqual(expect.arrayContaining(['December', '2026', '3 cups on 3 days, so far', 'balanced', '3 days', 'in a row', '54 g', 'Coffee of the month', 'Kochere']));
  });
  it('has a bean for each day with coffee, a number for each one without, and a dot for what is still to come', () => {
    const marks = draw([pull(1), pull(3), pull(22)]);
    expect(beans(marks).map((m) => m.day)).toEqual([1, 3, 22]);
    expect(texts(marks).filter((t) => /^\d{1,2}$/.test(t) && Number(t) > 1 && Number(t) < 32 && t !== '3').length).toBeGreaterThanOrEqual(19 - 1);
    expect(marks.filter((m) => m.look === 'to-come')).toHaveLength(9);
  });
  it('draws a larger bean for more cups, up to three', () => {
    const size = (n: number) => beans(draw(Array.from({ length: n }, (_, i) => pull(5, i))))[0].at![2];
    expect(size(2)).toBeGreaterThan(size(1));
    expect(size(3)).toBeGreaterThan(size(2));
    expect(size(4)).toBe(size(3));
  });
  it('puts each day under its weekday, Sunday first, as the iPhone does in Singapore', () => {
    // 1 December 2026 is a Tuesday, and 6 December a Sunday
    const [first, sunday, monday] = beans(draw([pull(1), pull(6), pull(7)])).map((m) => m.at!);
    expect(first[0]).toBeGreaterThan(monday[0]);
    expect(monday[0]).toBeGreaterThan(sunday[0]);
    expect(sunday[1]).toBeGreaterThan(first[1]);
    expect(texts(draw([])).filter((t) => /^[SMTWF]$/.test(t)).join('')).toBe('SMTWTFS');
  });
  it('gives a bean the colour of its roast', () => {
    const [m] = beans(draw([pull(1)]));
    expect(m.roast).toBe('light');
  });
  it('stays inside its frame, also in a month of six weeks and with a long name', () => {
    const long = { coffee: 'Finca El Mirador Geisha Extended Anaerobic Natural Lot 27 Reserve Selection', roaster: 'The Very Long Named Roasting Company' };
    for (const month of ['2026-12', '2026-08', '2026-02']) {
      for (const m of draw([1, 2, 3, 4, 5].map((d) => pull(d)), month, long)) {
        if (!('text' in m)) continue;
        const width = m.text.length * m.size * 0.52;
        const left = m.anchor === 'middle' ? m.x - width / 2 : m.anchor === 'end' ? m.x - width : m.x;
        expect(left, m.text).toBeGreaterThanOrEqual(0);
        expect(left + width, m.text).toBeLessThanOrEqual(WIDTH);
        expect(m.y, m.text).toBeLessThan(HEIGHT);
      }
    }
  });
  it('shows the photo of the coffee of the month, or else its bag', () => {
    const r = recap(logData({ shots: [pull(1)] }), '2026-12', now);
    const has = (photo: boolean) => poster(r, { coffee: 'Kochere' }, photo).map((m) => m.look);
    expect(has(true)).toContain('photo');
    expect(has(true)).not.toContain('bag-label');
    expect(has(false)).toContain('bag-label');
    expect(has(false)).not.toContain('photo');
  });
  it('is only a calendar for a month without coffee', () => {
    const said = texts(draw([], '2026-10'));
    expect(said).toContain('No coffee logged');
    expect(said).not.toContain('Coffee of the month');
  });
});

describe('a name on the poster', () => {
  it('goes onto two lines at most', () => {
    expect(wrap('Kochere', 20)).toEqual(['Kochere']);
    expect(wrap('Finca El Mirador Geisha Natural', 20)).toEqual(['Finca El Mirador', 'Geisha Natural']);
    expect(wrap('Finca El Mirador Geisha Extended Anaerobic Natural', 20)).toEqual(['Finca El Mirador', 'Geisha Extended...']);
    expect(wrap('Supercalifragilisticexpialidocious', 20)).toEqual(['Supercalifragilis...']);
  });
  it('counts Chinese and Japanese signs as wide ones', () => {
    expect(wrap('浅煎りエチオピアコチャレ', 20)).toEqual(['浅煎りエチオピア...']);
  });
});
