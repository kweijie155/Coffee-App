import { defaultRules, type LibraryRecipe } from '../engine';

// How the water goes in, small: time to the right, grams upwards. A bar under it for
// as long as the valve is closed. Only sizes of a picture.
const [LEFT, RIGHT, TOP, FLOOR] = [4, 44, 7, 37];
const [slow, quick] = defaultRules.fil.pouring.default_pour_rate_g_per_s;

export function PourPicture({ recipe: { steps = [], out_g, time_s } }: { recipe: LibraryRecipe }) {
  const last = steps.at(-1)?.at_s ?? 0;
  const end = Math.max(time_s?.[1] ?? 0, last * 1.25);
  const x = (s: number) => LEFT + ((RIGHT - LEFT) * Math.min(s, end)) / end;
  const y = (g: number) => FLOOR - ((FLOOR - TOP) * g) / out_g!;
  let before = 0;
  const line = steps.flatMap(({ at_s, to_g }, i) => {
    if (!to_g) return [];
    const until = Math.min(at_s + ((to_g - before) * 2) / (slow + quick), steps[i + 1]?.at_s ?? end);
    const pour = [[x(at_s), y(before)], [x(until), y(to_g)]];
    before = to_g;
    return pour;
  });
  const path = [[LEFT, FLOOR], ...line, [RIGHT, y(before)]].map((p) => p.map((n) => Math.round(n * 10) / 10).join(' ')).join('L');
  const closed = steps.flatMap((s, i) => (s.valve === 'closed' ? [[x(s.at_s), x(steps.slice(i + 1).find((o) => o.valve === 'open')?.at_s ?? end)]] : []));
  return (
    <svg className="pour-picture" viewBox="0 0 48 48" aria-hidden="true">
      <path className="pour-body" d={`M${path}V${FLOOR}Z`} />
      <path className="pour-line" pathLength="1" d={`M${path}`} />
      <path className="pour-floor" d={`M${LEFT} 42.5H${RIGHT}`} />
      {closed.map(([from, to]) => <path key={from} className="pour-closed" d={`M${from + 1.5} 42.5H${to - 1.5}`} />)}
    </svg>
  );
}
