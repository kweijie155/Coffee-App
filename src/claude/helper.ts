// Asks Claude through K's own helper (see the helper folder), which holds the key.
import { ClaudeProblem, SAYS, type Why } from './problem';
import { readAnswer, type Block, type Page, type Progress } from './stream';

export interface Helper { address: string; passcode: string }
export interface Ask { question: string; pictures?: string[]; search?: boolean } // pictures: JPEG in base64

export const MOST_PHOTOS = 4; // The helper takes no more at a time
// Claude sometimes takes a break during a long search, and goes on when asked again.
const ROUNDS = 5;
const TRY_MS = 15_000;

export async function askHelper(helper: Helper, ask: Ask, onProgress: (p: Progress) => void = () => {}, signal?: AbortSignal): Promise<{ text: string; pages: Page[] }> {
  let before: { content: Block[][]; container: string | null; pages: Page[] } = { content: [], container: null, pages: [] };
  for (let round = 0; round < ROUNDS; round++) {
    const res = await send(helper, '/ask', { ...ask, ...(round > 0 && { so_far: { content: before.content, container: before.container } }) }, signal);
    if (!res.body || !res.headers.get('content-type')?.includes('event-stream')) throw new ClaudeProblem('address');
    const { text, pages, paused, content, container } = await readAnswer(res.body, onProgress, before);
    if (!paused) return { text, pages };
    before = { content: [...before.content, content], container, pages };
  }
  throw new ClaudeProblem('cut');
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
