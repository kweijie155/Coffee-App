import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { calm } from '../app/device';
import type { JobState } from '../app/upkeep';
import { comesOff, middleOf, type Off } from './scatter';
import { onSight } from './seen';

// One picture for each job in maintenance.json, on a grid of 56 by 56. It starts clean,
// and gets dirtier as the ring around it fills up. When K has done the job it is done here
// too: the brush brushes, the soap foams, the burr spins (upkeep.css and motion.css).
type Spot = [x: number, y: number, r: number];
const around = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => {
  const a = ((i + turn) / n) * 2 * Math.PI;
  return [28 + r * Math.cos(a), 28 + r * Math.sin(a)].map((v) => Math.round(v * 10) / 10) as [number, number];
});
const HOLES = [[28, 28] as [number, number], ...around(6, 7.5), ...around(12, 15.5, 0.5)];
const TEETH = around(16, 10).map(([x, y], i) => `M${x} ${y}L${around(16, 20.5, 0.55)[i].join(' ')}`).join('');

const WAVE = 'q7.5-4.5 15 0t15 0 15 0 15 0 15 0 15 0 15 0V72H-24Z'; // wide enough to move along

// off: what comes off, and when
const DRAWINGS: Record<string, { drawing: ReactNode; dirt: Spot[]; lime?: boolean; off: [Off, number][] }> = {
  brush_grinder: {
    drawing: (
      <>
        <rect className="steel lit" x="11" y="-8" width="34" height="27" rx="7" />
        <circle className="dark" cx="28" cy="6" r="7" />
        <path className="dark" d="M20 19h16l-3 11H23Z" />
        <g className="job-brush">
          <g transform="translate(29 43) rotate(-32)">
            <rect className="wood" x="2" y="-3.6" width="27" height="7.2" rx="3.6" />
            <rect className="steel dim" x="-3" y="-5.4" width="6" height="10.8" rx="1.2" />
            <path className="bristles" d="M-3-5 -14-6.6v13.2L-3 5ZM-13.6-3.3-3-2.3M-13.8 0H-3M-13.6 3.3-3 2.3" />
          </g>
        </g>
      </>
    ),
    off: [['brushed', 0]],
    dirt: [[24.5, 32, 1.7], [30.5, 31, 1.5], [27.5, 35, 2], [21, 22.5, 1.5], [34.5, 23, 1.6], [22.5, 37.5, 1.5], [33, 35.5, 1.4], [18, 33.5, 1.6], [37.5, 31, 1.5], [28, 27.5, 2.3]],
  },
  backflush_detergent: {
    drawing: (
      <>
        <path className="steel lit" d="M17-4h22v17a7 7 0 0 1-7 7h-8a7 7 0 0 1-7-7Z" />
        <circle className="dark" cx="28" cy="7" r="5" />
        <g className="job-handle">
          <path className="steel" d="M15 26h26v5a9 9 0 0 1-9 9h-8a9 9 0 0 1-9-9Z" />
          <rect className="dark" x="39" y="27" width="24" height="6.4" rx="3.2" />
        </g>
        <rect className="dark" x="11.5" y="20" width="33" height="6" rx="2.4" />
        <g className="soap"><circle cx="17" cy="42" r="5" /><circle cx="37.5" cy="43" r="5.6" /><circle cx="26.5" cy="43.5" r="7" /><circle cx="33" cy="50" r="5.4" /><circle cx="20" cy="50" r="5" /><circle cx="11" cy="49" r="3.2" /></g>
      </>
    ),
    off: [['suds', 200], ['suds', 460]],
    dirt: [[21, 29.5, 1.9], [33.5, 30.5, 1.7], [26.5, 33.5, 2.2], [17.5, 23, 1.6], [37.5, 23, 1.7], [28, 22.5, 1.5], [22, 14.5, 1.6], [34.5, 15, 1.7], [31.5, 36, 1.7], [22.5, 36.5, 1.5]],
  },
  shower_screen: {
    drawing: (
      <>
        <circle className="steel dim" cx="28" cy="28" r="22.5" />
        <circle className="steel lit" cx="28" cy="28" r="20.5" />
        {HOLES.map(([x, y]) => <circle key={`${x} ${y}`} className="hole" cx={x} cy={y} r="1.7" />)}
        <path className="tank job-soak" d={`M-24 6${WAVE}`} />
      </>
    ),
    off: [['splash', 320], ['suds', 420]],
    dirt: [8, 2, 13, 5, 0, 16, 10, 3, 18, 7].map((n, i): Spot => [HOLES[n][0], HOLES[n][1], 2.9 + (i % 3) * 0.5]),
  },
  clean_burrs: {
    drawing: (
      <>
        <circle className="steel dim" cx="28" cy="28" r="23" />
        <circle className="steel lit" cx="28" cy="28" r="21.5" />
        <path className="teeth job-burr" d={TEETH} />
        <circle className="steel dim" cx="28" cy="28" r="9" />
        <circle className="dark" cx="28" cy="28" r="6.2" />
      </>
    ),
    off: [['spun', 0]],
    dirt: around(10, 15, 0.3).map(([x, y], i): Spot => [x + (i % 2 ? 2.4 : -1.6), y + (i % 3 ? 1.4 : -2), 2 + (i % 3) * 0.45]),
  },
  water_filter: {
    lime: true,
    drawing: (
      <>
        <path className="tank job-water" d={`M-24 34${WAVE}`} />
        <g className="job-cartridge">
          <rect className="cartridge-cap" x="19" y="7" width="18" height="8" rx="2.4" />
          <rect className="cartridge" x="16" y="13" width="24" height="32" rx="5" />
          <path className="cartridge-line" d="M20 19.5h16M20 39.5h16" />
          <path className="blue-drop" d="M28 22c3 3.9 4.9 6.2 4.9 9a4.9 4.9 0 0 1-9.8 0c0-2.8 1.9-5.1 4.9-9Z" />
        </g>
      </>
    ),
    off: [['splash', 640]],
    dirt: [[19.5, 41.5, 1.8], [36.5, 24, 1.7], [22, 24.5, 1.5], [35, 41, 2], [38, 34, 1.6], [18.5, 33, 1.8], [28, 42.5, 1.7], [33.5, 17, 1.5], [21.5, 16.5, 1.6], [25, 37.5, 1.5]],
  },
};

type Shown = Pick<JobState, 'job' | 'share' | 'due' | 'lastDone'>;

export function JobPicture({ job, share, due, lastDone, small }: Shown & { small?: boolean }) {
  const { drawing, dirt, lime, off } = DRAWINGS[job.id];
  const far = Math.min(1, share);
  const picture = useRef<HTMLSpanElement>(null);
  const before = useRef(lastDone);
  useLayoutEffect(() => onSight(picture.current), []);
  useLayoutEffect(() => {
    const done = (lastDone ?? '') > (before.current ?? '');
    before.current = lastDone;
    if (!done || calm()) return;
    const el = picture.current!;
    const { width } = el.getBoundingClientRect();
    el.dataset.cleans = '';
    const wait = off.map(([what, ms]) => setTimeout(() => comesOff(what, middleOf(el), width), ms));
    void Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => delete el.dataset.cleans);
    return () => wait.forEach(clearTimeout);
  }, [lastDone, off]);
  return (
    <span ref={picture} className={small ? 'job-picture small' : 'job-picture'} data-job={job.id} data-due={due || undefined} data-share={far} style={{ '--share': far } as CSSProperties} aria-hidden="true">
      <span className="job-disc">
        <svg viewBox="0 0 56 56">
          {drawing}
          <g className={lime ? 'dirt lime' : 'dirt'}>{dirt.map(([x, y, r], n) => <circle key={n} data-on={n < Math.round(far * dirt.length) || undefined} cx={x} cy={y} r={r} style={{ '--nth': n } as CSSProperties} />)}</g>
        </svg>
      </span>
      <svg className="job-ring" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r="33.5" />
        <circle className="job-way" cx="36" cy="36" r="33.5" pathLength="1" />
      </svg>
    </span>
  );
}

// In the place of the button "Done", for the rest of the day.
export const JobTick = () => <span className="job-tick" aria-hidden="true"><svg viewBox="0 0 26 26"><path d="m7 13.5 4.2 4.2L19 9" pathLength="1" /></svg></span>;
