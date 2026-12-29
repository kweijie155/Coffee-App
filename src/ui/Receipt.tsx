import type { ReactNode } from 'react';
import { useNavigationType } from 'react-router';
import { onSight } from './seen';

// Around the card with everything about a shot or a brew. Right after K saved it, the card
// is printed like a receipt: it comes out from under the one above it.
export function Receipt({ children }: { children: ReactNode }) {
  const justSaved = useNavigationType() === 'REPLACE'; // the form takes itself out of the way like that
  return <div className={justSaved ? 'receipt prints' : 'receipt'} ref={justSaved ? onSight : undefined}>{children}</div>;
}
