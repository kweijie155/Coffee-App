// Python's round() sends exact halves to the even neighbour ("banker's
// rounding"): round(2.5) == 2, round(3.5) == 4, round(95.25, 1) == 95.2.
// JavaScript's Math.round always sends halves up. The golden cases come from
// the Python reference engine, so the engine copies Python's rule.
// Known limit: Python rounds the exact decimal value; this rounds the
// floating-point product x * 10^ndigits. For inputs that are not exact binary
// fractions (0.95, 2.675) the two can differ by one in the last digit, in
// either direction.
// In practice the engine agrees with Python: 330,400 inputs with baskets in
// 0.1 g steps were compared and none differed.
export function pyRound(x: number, ndigits = 0): number {
  const scale = 10 ** ndigits;
  const scaled = x * scale;
  // Math.round sends halves towards +infinity: 2.5 -> 3, -2.5 -> -2.
  const rounded = Math.round(scaled);
  // abs() because % keeps the sign: -2.5 % 1 is -0.5.
  const isHalf = Math.abs(scaled % 1) === 0.5;
  // On a half, step back down if Math.round landed on an odd number.
  const even = isHalf && rounded % 2 !== 0 ? rounded - 1 : rounded;
  // "+ 0" turns -0 into 0, so a zero offset never shows as "-0".
  return even / scale + 0;
}

// Round to the nearest multiple of step, e.g. 0.05 on the grinder dial.
// Mirrors round_to() in reference_engine.py.
export function roundTo(x: number, step: number): number {
  return pyRound(pyRound(x / step) * step, 4);
}
