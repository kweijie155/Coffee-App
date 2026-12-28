// Asks Claude through K's own helper (see the helper folder), which holds the key.
import { ClaudeProblem, SAYS, type Why } from './problem';
import { readAnswer } from './stream';

export interface Helper { address: string; passcode: string }
export interface Ask { question: string; pictures?: string[] } // pictures: JPEG in base64

export const MOST_PHOTOS = 4; // The helper takes no more at a time
const TRY_MS = 15_000;

// Gives the answer, and calls onText with what there is of it while it comes in.
export async function askHelper(helper: Helper, ask: Ask, onText?: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const res = await send(helper, '/ask', ask, signal);
  if (!res.body || !res.headers.get('content-type')?.includes('event-stream')) throw new ClaudeProblem('address');
  return readAnswer(res.body, onText);
}

// Whether the address, the passcode and the key are right. Costs nothing. Gives the
// name of the Claude that answers.
export async function tryHelper(helper: Helper): Promise<string> {
  const stop = new AbortController();
  const tooLong = setTimeout(() => stop.abort(new ClaudeProblem('address')), TRY_MS);
  try {
    const said = (await (await send(helper, '/try', {}, stop.signal)).json().catch(() => null)) as { model?: string } | null;
    if (!said?.model) throw new ClaudeProblem('address');
    return said.model;
  } finally {
    clearTimeout(tooLong);
  }
}

async function send({ address, passcode }: Helper, path: string, body: object, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(address + path, { method: 'POST', headers: { authorization: `Bearer ${passcode}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e;
    throw new ClaudeProblem(navigator.onLine === false ? 'offline' : 'address', String(e));
  }
  if (res.ok) return res;
  const said = (await res.json().catch(() => null)) as { error?: string; detail?: string } | null;
  throw said?.error && said.error in SAYS ? new ClaudeProblem(said.error as Why, said.detail) : new ClaudeProblem('address', `${res.status} from ${address}`);
}

export function helperAddress(typed: string): string | null {
  const text = typed.trim();
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full)) return null;
  const { protocol, hostname, origin } = new URL(full);
  return (protocol === 'https:' && hostname.includes('.')) || hostname === 'localhost' ? origin : null;
}

// No letters that look like others, because K may have to type it over.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const makePasscode = () => [...crypto.getRandomValues(new Uint32Array(16))].map((n, i) => (i > 0 && i % 4 === 0 ? '-' : '') + LETTERS[n % LETTERS.length]).join('');
