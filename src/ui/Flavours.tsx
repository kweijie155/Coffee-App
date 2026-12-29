import type { CSSProperties } from 'react';
import { flavours } from '../app/flavours';
import { onSight } from './seen';

// The drawings, by name. They are small, so the build puts them inside the app itself.
const DRAWINGS = import.meta.glob<string>('./flavours/*.svg', { eager: true, query: '?url', import: 'default' });

// Tasting notes as chips. A sentence gives none, and stays among the facts.
export function Flavours({ notes }: { notes: string }) {
  const list = flavours(notes);
  if (list.length === 0) return null;
  return (
    <ul className="flavours" aria-label="Tasting notes" ref={onSight}>
      {list.map(({ word, picture }, i) => <li key={word} style={{ '--nth': i } as CSSProperties}>{picture && <img src={DRAWINGS[`./flavours/${picture}.svg`]} alt="" width="22" height="22" />}{word}</li>)}
    </ul>
  );
}
