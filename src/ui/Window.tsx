import type { ReactNode } from 'react';
import { beanLook } from '../app/beanLook';
import { developed, usePhoto } from '../app/photo';
import type { Bean } from '../storage/types';
import { Frost, Label } from './CoffeePicture';

// The window in a coffee's card: K's photo of the bag, else the bean itself among
// what tells how it was processed. It says nothing that the words beside it don't
// say, so VoiceOver skips it. fly: as in CoffeePicture.tsx. children: what is stuck
// on it.
export function Window({ bean, size = 'm', frozen = false, fly, children }: { bean: Bean; size?: 's' | 'm' | 'l'; frozen?: boolean; fly?: string; children?: ReactNode }) {
  const { src, waiting, fresh } = usePhoto(bean);
  const look = beanLook(bean);
  return (
    <span className={`window ${size}`} data-process={look.process} data-roast={look.roast} data-fly={fly} aria-hidden="true">
      <span className="pane">
        {src ? <img key={src} className={fresh ? 'develops' : undefined} onAnimationEnd={developed} src={src} alt="" decoding="async" draggable={false} /> : !waiting && <Label look={look} cover />}
        {frozen && <svg viewBox="0 0 64 64" preserveAspectRatio="none"><Frost /></svg>}
      </span>
      {children}
    </span>
  );
}
