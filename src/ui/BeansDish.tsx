import type { CSSProperties, ReactNode } from 'react';
import { developed, useBeansPhoto } from '../app/photo';
import type { RoastClass } from '../engine';
import type { Bean as Coffee, PhotoPart } from '../storage/types';
import { Bean } from './CoffeePicture';

// A handful of beans in a small dish, seen from above. x and y from its middle.
const HANDFUL: { x: number; y: number; tilt: number; flip: boolean }[] = [
  { x: -13, y: -13, tilt: 60, flip: false }, { x: 4, y: -17, tilt: -20, flip: true }, { x: 17, y: -5, tilt: 95, flip: false },
  { x: -18, y: 4, tilt: 5, flip: true }, { x: 14, y: 13, tilt: -50, flip: true }, { x: -5, y: 17, tilt: 30, flip: false }, { x: -1, y: 0, tilt: -80, flip: false },
];

export const Handful = ({ roast, round = false }: { roast: RoastClass | null; round?: boolean }) => (
  <svg viewBox="0 0 64 64" data-roast={roast ?? 'none'}>
    {HANDFUL.map(({ x, y, tilt, flip }, i) => <g key={i} className="in-dish" style={{ '--i': i } as CSSProperties} transform={`translate(${x} ${y})`}><Bean look={{ round, tilt, flip }} y={32} scale={0.054} shadow /></g>)}
  </svg>
);

// The part of a photo that is full of beans fills the dish.
const Filled = ({ src, part, fresh }: { src: string; part: PhotoPart | null; fresh?: boolean }) => (
  <img
    className={fresh ? 'develops' : undefined} onAnimationEnd={developed} src={src} alt="" loading="lazy" decoding="async" draggable={false}
    style={part ? { position: 'absolute', maxWidth: 'none', width: `${100 / part.w}%`, height: `${100 / part.h}%`, left: `${(-100 * part.x) / part.w}%`, top: `${(-100 * part.y) / part.h}%` } : undefined}
  />
);

// It says nothing that the words beside it don't say, so VoiceOver skips it.
export const Dish = ({ size = 'm', photo, roast, round, children }: { size?: 's' | 'm' | 'l'; photo?: { src: string; part: PhotoPart | null; fresh?: boolean } | null; roast: RoastClass | null; round?: boolean; children?: ReactNode }) => (
  <span className={`dish ${size}`} aria-hidden="true">
    <span className="dish-in">{photo ? <Filled key={photo.src} {...photo} /> : <Handful roast={roast} round={round} />}</span>
    {children}
  </span>
);

// The dish of a coffee: with K's photo of its beans in it, once there is one.
export function BeansDish({ bean, size, children }: { bean: Coffee; size?: 's' | 'm' | 'l'; children?: ReactNode }) {
  const { src, fresh } = useBeansPhoto(bean);
  const round = !bean.species.includes('arabica') && bean.species.length > 0;
  return <Dish size={size} photo={src ? { src, part: bean.beans_photo?.part ?? null, fresh } : null} roast={bean.roast_class_resolved} round={round}>{children}</Dish>;
}
