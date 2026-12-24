import { useRef, useState, type ReactNode } from 'react';
import { Field } from './bits';
import { Icon } from './Icon';

interface Props {
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (text: string) => void;
  refuse?: (text: string) => string | null; // why this can't be meant
}

// A box for text from elsewhere. Its button puts in what K has copied, which saves
// holding a finger on the box. The phone asks K first.
export function PasteBox({ label, hint, error, value, onChange, refuse }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function paste() {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      box.current?.focus();
      return setProblem('The app may not read what you copied. Hold your finger in the box, then tap Paste.');
    }
    const no = text.trim() ? refuse?.(text) : 'You have not copied any text yet.';
    setProblem(no ?? null);
    if (!no) onChange(text);
  }
  return (
    <Field
      label={label} hint={hint} error={error ?? problem ?? undefined}
      mark={'clipboard' in navigator && <button type="button" className="button small paste" onClick={() => void paste()}><Icon name="paste" />Paste</button>}
    >
      {(p) => <textarea {...p} ref={box} rows={5} autoCapitalize="off" value={value} onChange={(e) => { setProblem(null); onChange(e.target.value); }} />}
    </Field>
  );
}
