import { useLayoutEffect, useState } from 'react';
import { calm } from '../app/device';
import { counted } from '../app/digits';
import { cameBack } from '../app/move';

// Words with a sum in them, which counts up from nothing when K comes to its screen. Only
// for what K has done so far, never for a number of a recipe.
export function Sum({ of, wait, ms }: { of: string; wait: number; ms: number }) {
  const [part, setPart] = useState(1);
  useLayoutEffect(() => {
    if (calm() || cameBack()) return; // only known once the last screen has gone
    setPart(0);
    const from = performance.now() + wait;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - from) / ms));
      setPart(1 - (1 - t) ** 2);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [wait, ms]);
  return counted(of, part);
}
