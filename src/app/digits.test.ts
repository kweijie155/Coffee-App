import { describe, expect, it } from 'vitest';
import { rolled } from './digits';

// A short way to write what a number does: "1.[7>6][0>5]", and which way it rolls.
const drawn = (was: string, now: string) => {
  const roll = rolled(was, now);
  if (!roll) return null;
  return `${roll.way > 0 ? 'up' : 'down'} ${roll.cells.map((c) => (c.was === c.now ? c.now : `[${c.was}>${c.now}]`)).join('')}`;
};

describe('which digits of a number roll', () => {
  it('rolls only the ones that changed, the way the number went', () => {
    expect(drawn('1.70', '1.65')).toBe('down 1.[7>6][0>5]');
    expect(drawn('1.65', '1.75')).toBe('up 1.[6>7]5');
  });

  it('rolls nothing when nothing changed', () => {
    expect(rolled('1.70', '1.70')).toBeNull();
  });

  it('lines up at the unit when the number gets longer or shorter', () => {
    expect(drawn('9.8 g', '10.2 g')).toBe('up [>1][9>0].[8>2] g');
    expect(drawn('10.2 g', '9.8 g')).toBe('down [1>][0>9].[2>8] g');
  });

  it('rolls both ends of a range', () => {
    expect(drawn('27-31 s', '28-33 s')).toBe('up 2[7>8]-3[1>3] s');
  });

  it('goes by the first number, also with words before it', () => {
    expect(drawn('Preset 2', 'Preset 1')).toBe('down Preset [2>1]');
    expect(drawn('1:05', '0:58')).toBe('down [1>0]:[0>5][5>8]');
  });

  it('changes as a whole when it is another kind of value', () => {
    expect(drawn('Short', 'Standard')).toBe('up [Short>Standard]');
    expect(drawn('36 g', 'as usual')).toBe('up [36 g>as usual]');
    expect(drawn('30 s', '27-31 s')).toBe('down [30 s>27-31 s]');
  });

  it('counts how many roll, so the last one can end together with the others', () => {
    const roll = rolled('1.70', '2.85')!;
    expect(roll.cells.map((c) => c.nth)).toEqual([2, null, 1, 0]);
    expect(roll.last).toBe(2);
  });
});
