// iPhone specifics (SPEC section 3).
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const isPhone = () => window.matchMedia('(pointer: coarse)').matches;

// K asked the phone for less motion.
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Bring part of the screen into view, gently unless K asked for less motion.
export function showOnScreen(id: string): void {
  const el = document.getElementById(id);
  el?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  el?.focus({ preventScroll: true });
}

// Ask the browser not to clear this app's data when the phone is low on space.
export function keepStorage(): void {
  if (isInstalled()) void navigator.storage?.persist?.();
}

// Keep the screen on while the timer is showing. The phone drops the lock when
// the app goes to the background, so take it again on return.
export function holdScreenOn(): () => void {
  let lock: WakeLockSentinel | undefined;
  let stopped = false;
  const take = async () => {
    try {
      const l = await navigator.wakeLock?.request('screen');
      if (stopped) void l?.release();
      else lock = l;
    } catch {
      // Low power mode can refuse. The timer still works.
    }
  };
  const onShow = () => { if (document.visibilityState === 'visible') void take(); };
  void take();
  document.addEventListener('visibilitychange', onShow);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onShow);
    void lock?.release();
  };
}

export type SaveResult = 'saved' | 'cancelled';

// The share sheet on a phone (Save to Files, AirDrop...), or a download.
export const saveFile = (name: string, text: string): Promise<SaveResult> => handOver(new File([text], name, { type: 'application/json' }));
export async function handOver(file: File): Promise<SaveResult> {
  if (isPhone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // Sharing isn't allowed here, so download instead.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}

// The share sheet with a text (Messages, WhatsApp, Notes...). Where there is none, the
// text is copied.
export async function shareText(text: string): Promise<'shared' | 'cancelled' | 'copied' | 'failed'> {
  if (isPhone() && navigator.canShare?.({ text })) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
