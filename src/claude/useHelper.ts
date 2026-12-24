import { useState } from 'react';
import { readStored, useStored, writeStored } from '../app/data';
import { makePasscode, type Helper } from './helper';

// K's own helper, and the name of the Claude that answered last. All of it stays on
// this phone: the passcode is a secret, so it isn't in the backup.
export interface MyHelper extends Helper { model: string }
export const useHelper = () => useStored<MyHelper | null>('helper', null);

// While K is setting it up. The passcode is there from the start and stays the same,
// because K puts it in Cloudflare and only then comes back here.
export function useHelperDraft(): [Helper, (draft: Helper | null) => void] {
  const [draft, setDraft] = useState<Helper>(() => {
    const kept = readStored<Helper>('helper-draft');
    if (kept) return kept;
    const fresh = { address: '', passcode: makePasscode() };
    writeStored('helper-draft', fresh);
    return fresh;
  });
  return [draft, (next) => { writeStored('helper-draft', next); if (next) setDraft(next); }];
}
