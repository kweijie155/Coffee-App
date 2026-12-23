import { useState } from 'react';

// Saving a form. While it saves, the button is off. A save that fails leaves the
// form as it is, with a message, and can be tried again.
export function useSaving() {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<Error | null>(null);
  // Gives back what was saved, or null. After a success the form closes, so it
  // stays off: turning it on again would keep the finished draft once more.
  async function save<T>(work: () => Promise<T>): Promise<T | null> {
    setSaving(true);
    setFailed(null);
    try {
      return await work();
    } catch (e) {
      setFailed(e as Error);
      setSaving(false);
      return null;
    }
  }
  return { saving, failed, save };
}
