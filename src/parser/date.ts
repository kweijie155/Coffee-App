// Dates printed on a bag (08, "Dates").
import { daysBetween, longDate, makeDate, MONTHS } from '../lib/dates';
import { glossary, type Glossary, type Market } from './glossary';

export interface DateReading {
  iso: string;
  text: string; // as printed
  yearAssumed: boolean;
}

// Why a roast date can't be right, or null if it can.
export function roastDateProblem(iso: string, today: string, g: Glossary = glossary): string | null {
  const age = daysBetween(iso, today);
  const { reject_if_future, reject_if_older_than_days: limit } = g.date_rules;
  if (reject_if_future && age < 0) return `${longDate(iso)} is in the future.`;
  if (age > limit) return `${longDate(iso)} is more than ${limit} days ago.`;
  return null;
}

const MONTH = MONTHS.map((m) => (m === 'May' ? 'May' : `${m.slice(0, 3)}(?:${m.slice(3)})?`)).join('|').replace('Sep(', 'Sept?(');
const monthNumber = (name: string) => MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;

// Buddhist Era and Minguo years become ordinary ones; "26" becomes 2026.
function fullYear(year: number, digits: number, g: Glossary): number {
  const r = g.date_rules;
  if (year >= r.thai_be_year_range[0] && year <= r.thai_be_year_range[1]) return year - r.thai_buddhist_era_offset;
  if (digits === 3 && year >= r.taiwan_minguo_year_range[0] && year <= r.taiwan_minguo_year_range[1]) {
    return year + r.taiwan_minguo_offset;
  }
  return digits <= 2 ? 2000 + year : year;
}

// The first date in the text, read every way it could be meant. One reading
// means it is certain; two mean day and month could be either way round, with
// the market's own order first. An empty list means there is no date.
export function readDates(text: string, today: string, market: Market = 'SG', g: Glossary = glossary): DateReading[] {
  const reading = (y: number, m: number, d: number, printed: string, yearAssumed = false): DateReading[] => {
    const iso = makeDate(y, m, d);
    return iso ? [{ iso, text: printed.trim(), yearAssumed }] : [];
  };
  // With no year printed, take the latest one that isn't in the future.
  const withoutYear = (m: number, d: number, printed: string) => {
    const year = Number(today.slice(0, 4));
    const thisYear = makeDate(year, m, d);
    return reading(thisYear && daysBetween(thisYear, today) >= 0 ? year : year - 1, m, d, printed, true);
  };

  const cjk = text.match(/(\d{2,4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/);
  if (cjk) return reading(fullYear(Number(cjk[1]), cjk[1].length, g), Number(cjk[2]), Number(cjk[3]), cjk[0]);

  const named =
    text.match(new RegExp(`(?<!\\d)(?<d>\\d{1,2})(?:st|nd|rd|th)?[\\s.,/-]*(?<m>${MONTH})\\.?(?:[\\s.,/'-]*(?<y>\\d{4}|\\d{2})(?!\\d))?`, 'i')) ??
    text.match(new RegExp(`(?<![a-z])(?<m>${MONTH})\\.?\\s*(?<d>\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:[\\s.,/'-]*(?<y>\\d{4}|\\d{2})(?!\\d))?`, 'i'));
  if (named?.groups) {
    const { d, m, y } = named.groups;
    if (y === undefined) return withoutYear(monthNumber(m), Number(d), named[0]);
    return reading(fullYear(Number(y), y.length, g), monthNumber(m), Number(d), named[0]);
  }

  const order = g.date_rules.default_order_by_market[market];
  const n = text.match(/(?<!\d)(\d{1,4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{4}|\d{1,2})(?!\d)/);
  if (!n) {
    // "05/12" is only a date when it stands alone after the label. "1.5 kg" and
    // "24/7" aren't.
    const short = text.match(/^[\s:.,-]*(\d{1,2})\s*[/.]\s*(\d{1,2})(?![\d./-]|\s*[\p{L}%])/u);
    if (!short || (short[1] === '24' && short[2] === '7')) return [];
    return eitherWay(Number(short[1]), Number(short[2]), (m, d) => withoutYear(m, d, short[0].replace(/^[\s:.,-]+/, '')));
  }
  const [printed, a, b, c] = n;
  // Year first: four digits, a Minguo year, or a market that writes it that way.
  if (a.length >= 3 || (c.length <= 2 && order === 'YMD')) {
    return reading(fullYear(Number(a), a.length, g), Number(b), Number(c), printed);
  }
  const year = fullYear(Number(c), c.length, g);
  return eitherWay(Number(a), Number(b), (m, d) => reading(year, m, d, printed));

  function eitherWay(first: number, second: number, make: (m: number, d: number) => DateReading[]): DateReading[] {
    if (first > 12) return make(second, first);
    if (second > 12) return make(first, second);
    if (first === second) return make(first, second);
    const dmy = make(second, first);
    const mdy = make(first, second);
    return order === 'MDY' ? [...mdy, ...dmy] : [...dmy, ...mdy];
  }
}
