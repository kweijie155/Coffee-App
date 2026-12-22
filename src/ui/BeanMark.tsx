import { useId } from 'react';

// The app's own bean. Its two halves come together when a coffee is dialed in.
const SEAM = 'M256 60v18c-60 72 60 122 0 178s-60 106 0 178v26';

export function BeanMark() {
  const id = useId();
  const half = (side: 'left' | 'right') => (
    <g className={`bean-${side}`}>
      <path clipPath={`url(#${id})`} d={`${SEAM}H${side === 'left' ? 100 : 412}V60z`} />
    </g>
  );
  return (
    <svg className="bean-mark" viewBox="56 56 400 400" aria-hidden="true">
      <clipPath id={id}><ellipse cx="256" cy="256" rx="128" ry="178" /></clipPath>
      <g transform="rotate(38 256 256)">
        {half('left')}
        {half('right')}
        <path className="bean-seam" clipPath={`url(#${id})`} d={SEAM} />
      </g>
    </svg>
  );
}
