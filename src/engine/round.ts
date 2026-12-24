// Rounds the way Python's round() does. The golden cases come from the Python
// reference engine, so the two must agree to the last digit. Math.round isn't
// enough, for two reasons:
// - Exact halves: Python picks the even neighbour (2.5 -> 2, 3.5 -> 4), while
//   Math.round always sends halves up.
// - Near halves: a computer can't store 2.675 exactly and keeps a value just
//   below it, so Python gives 2.67. Math.round needs x * 100 first, and that
//   multiplication lands on exactly 267.5, which hides the difference.
export function pyRound(x: number, ndigits = 0): number {
  const size = Math.abs(x);
  // toFixed works from the exact stored value, as Python does, but it sends
  // exact halves up.
  let result = size.toFixed(ndigits);
  // An exact half is an odd number of halves, of quarters with one digit, of
  // eighths with two, and so on: 2.5 = 5/2, 0.25 = 1/4, 0.125 = 1/8. Multiplying
  // by a power of two loses nothing, so this is exact.
  const isHalf = (size * 2 ** (ndigits + 1)) % 2 === 1;
  if (isHalf && /[13579]$/.test(result)) {
    // It went up to an odd digit. The even neighbour is the one below: the same
    // digits, simply cut off.
    result = size.toFixed(ndigits + 1).slice(0, -1);
  }
  // "+ 0" turns -0 into 0, so a zero offset never shows as "-0".
  return Math.sign(x) * Number(result) + 0;
}

// Round up to a multiple of step, for limits that must not be crossed. The
// inner rounding stops 1.5 stored as 1.5000000001 from going up a step.
// Mirrors ceil_to() in reference_engine.py.
export function ceilTo(x: number, step: number): number {
  return pyRound(Math.ceil(pyRound(x / step, 6)) * step, 4);
}

// Round to the nearest multiple of step, e.g. 0.05 on the grinder dial.
// Mirrors round_to() in reference_engine.py.
export function roundTo(x: number, step: number): number {
  return pyRound(pyRound(x / step) * step, 4);
}
