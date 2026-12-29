import { useId, useLayoutEffect, useState, type CSSProperties, type Ref } from 'react';
import { calm } from '../app/device';
import { counted } from '../app/digits';
import { cameBack } from '../app/move';
import { BARE, HEIGHT, WIDTH, type Mark } from '../app/poster';
import { paintStyle, toneOf, toneStyle } from '../app/tone';
import type { Bean } from '../storage/types';

const OVER = 70; // above the sheet nothing of a bean shows, before it falls
const COUNT = { delay: 260, ms: 760 }; // as long as the beans fall (src/motion.css)

// The poster of a month on the screen (src/app/poster.ts). One element for each mark,
// in the same order, because the picture K shares takes its colours from here. It has
// the colour of the coffee of the month (bean, null in a month without). words: all of it, for VoiceOver.
export function Poster({ marks, bean, photo, words, ref }: { marks: Mark[]; bean: Bean | null; photo: string | null; words: string; ref: Ref<SVGSVGElement> }) {
  const clip = useId();
  const own = bean?.photo?.colour;
  const style = bean ? { ...toneStyle(toneOf(bean)), ...(own && paintStyle(own)) } : undefined;
  return (
    <svg ref={ref} className={['poster', bean && 'toned', own && 'own'].filter(Boolean).join(' ')} viewBox={`0 0 ${WIDTH} ${bean ? HEIGHT : BARE}`} role="img" aria-label={words} style={style} data-process={bean?.process_normalised ?? 'none'}>
      {marks.map((m, i) => {
        const [x, y, scale, turn, mirrored] = m.at ?? [];
        const look = {
          className: m.look, 'data-roast': m.roast, 'data-falls': (m.roast && m.day) || undefined,
          style: m.day === undefined ? undefined : { '--day': m.day, '--fall': `${-OVER - (y ?? 0)}px` } as CSSProperties,
          transform: m.at && `translate(${x} ${y}) rotate(${turn}) scale(${mirrored ? -scale! : scale} ${scale})${m.look.startsWith('bean') ? ' translate(-256 -256)' : ''}`,
        };
        if ('text' in m) return <text key={i} {...look} x={m.x} y={m.y} fontSize={m.size} textAnchor={m.anchor}>{m.sum ? <Sum of={m.text} /> : m.text}</text>;
        if ('photo' in m) {
          return (
            <g key={i} {...look}>
              <clipPath id={clip}><rect x={m.x} y={m.y} width={m.width} height={m.height} rx={m.round} /></clipPath>
              {photo && <image href={photo} x={m.x} y={m.y} width={m.width} height={m.height} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />}
            </g>
          );
        }
        return <path key={i} {...look} d={m.d} strokeWidth={m.line} />;
      })}
    </svg>
  );
}

// A sum that counts along with the falling beans. The picture K shares has its own copy of
// the words (src/app/picture.ts), so it is never caught halfway.
function Sum({ of }: { of: string }) {
  const [part, setPart] = useState(1);
  useLayoutEffect(() => {
    if (calm() || cameBack()) return; // only known once the last screen has gone
    setPart(0);
    const from = performance.now() + COUNT.delay;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - from) / COUNT.ms));
      setPart(1 - (1 - t) ** 2);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return counted(of, part);
}
