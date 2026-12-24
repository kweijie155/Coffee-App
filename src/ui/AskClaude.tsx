import { useEffect, useState, type ReactNode } from 'react';
import { claudeLink } from '../claude/question';
import { Icon } from './Icon';
import { Steps } from './Steps';

// Asking Claude without any set-up. K takes the question to the Claude app and
// brings the answer back, to the box in the last step (children).
export function AskClaude({ question, there, children }: { question: string; there: string; children: ReactNode }) {
  const [copied, setCopied] = useState<boolean | null>(null); // null: not asked yet
  const [back, setBack] = useState(false); // K went to Claude and is here again

  useEffect(() => {
    if (copied === null) return;
    const look = () => { if (document.visibilityState === 'visible') setBack(true); };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(question);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Steps at={copied === null ? 0 : back ? 2 : 1}>
      <>
        {/* The question goes along in the link. It is copied too, for when Claude opens without it. */}
        <a className={copied === null ? 'button primary' : 'button'} href={claudeLink(question)} target="_blank" rel="noreferrer" onClick={() => void copy()}><Icon name="copy" />Copy and open Claude</a>
        <p className="hint" role="status">
          {copied === null ? 'The question is ready. It goes to your own Claude account, in the Claude app or on claude.ai.' : copied ? 'Copied. If Claude opens empty, hold your finger in its box and tap Paste.' : "The question couldn't be copied. Open it here, and copy it by hand."}
        </p>
        <details className="asked">
          <summary>See the question</summary>
          <p>{question}</p>
        </details>
      </>
      <p>{there}</p>
      {children}
    </Steps>
  );
}
