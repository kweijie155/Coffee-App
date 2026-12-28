import { describe, expect, it } from 'vitest';
import { dayName } from './dates';

describe('the name of a day in History', () => {
  const name = (day: string) => dayName(day, '2026-12-22');
  it('is Today and Yesterday, then the day of the week with its date', () => {
    expect(['2026-12-22', '2026-12-21', '2026-12-20', '2026-01-01'].map(name)).toEqual(['Today', 'Yesterday', 'Sunday 20 December', 'Thursday 1 January']);
  });
  it('has the year when that is another one', () => {
    expect(name('2025-12-31')).toBe('Wednesday 31 December 2025');
    expect(dayName('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });
  it('is the date for a day after today, when the phone\'s clock was wrong', () => {
    expect(name('2026-12-23')).toBe('Wednesday 23 December');
  });
});
