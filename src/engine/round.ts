// Python's round() sends exact halves to the even neighbour ("banker's
// rounding"): round(2.5) == 2, round(3.5) == 4, round(95.25, 1) == 95.2.
// JavaScript's Math.round always sends halves up. The golden cases come from
// the Python reference engine, so the engine copies Python's rule.
// Known limit: when x * 10^ndigits lands exactly on .5 in floating point
// but x itself sits just below the half (2.675 is stored as 2.67499...),
// this rounds to even (2.68) where Python gives 2.67. No engine value hits this.
export function pyRound(x: number, ndigits = 0): number {
  const scale = 10 ** ndigits;
  const scaled = x * scale;
  const rounded = Math.round(scaled);
  const isHalf = Math.abs(scaled % 1) === 0.5;
  const even = isHalf && rounded % 2 !== 0 ? rounded - 1 : rounded;
  return even / scale;
}

// Round to the nearest multiple of step, e.g. 0.05 on the grinder dial.
// Mirrors round_to() in reference_engine.py.
export function roundTo(x: number, step: number): number {
  return pyRound(pyRound(x / step) * step, 4);
}
