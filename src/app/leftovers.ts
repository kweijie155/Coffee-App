// What earlier versions kept beside the log and this one has no use for. The helper that
// asked Claude had an address and a passcode, and a secret shouldn't stay without a reason.
const GONE = ['coffee-helper', 'coffee-helper-draft'];

export function clearLeftovers(store?: Pick<Storage, 'removeItem'>): void {
  try {
    for (const key of GONE) (store ?? localStorage).removeItem(key);
  } catch (e) {
    console.error(e); // no store here, so nothing was left in it
  }
}
