import { useState } from 'react';
import { shareText } from '../app/device';
import { Icon } from './Icon';

// Hands a recipe to the phone's own share sheet as plain text. Where there is none, it
// is copied. text: written only when K taps. what: for VoiceOver, when it is only a picture.
export function ShareButton({ text, what, small = false }: { text: () => string; what: string; small?: boolean }) {
  const [copied, setCopied] = useState<boolean | null>(null); // null: nothing to say
  async function share() {
    setCopied(null);
    const how = await shareText(text());
    setCopied(how === 'copied' ? true : how === 'failed' ? false : null);
  }
  const says = copied ? 'Copied' : copied === false ? 'Couldn\'t share' : '';
  if (small) {
    return (
      <button type="button" className="icon-button share-small" onClick={() => void share()}>
        <Icon name={copied ? 'check' : 'share'} /><span className="visually-hidden">Share {what}</span><span className="visually-hidden" role="status">{says}</span>
      </button>
    );
  }
  return <button type="button" className="button" aria-label={says ? undefined : `Share ${what}`} onClick={() => void share()}><Icon name={copied ? 'check' : 'share'} /><span role="status">{says || 'Share'}</span></button>;
}
