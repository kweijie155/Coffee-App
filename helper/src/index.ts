// The helper: a small program that runs on K's own Cloudflare account. It keeps the
// key to Claude, so the app never sees it. It checks the passcode, passes the app's
// question on to Claude, and the answer back as it comes. It stores nothing.
import Anthropic from '@anthropic-ai/sdk';

export interface Env {
  ANTHROPIC_API_KEY?: string; // secret
  PASSCODE?: string; // secret, the same as in the app
  MODEL: string;
  APP_ADDRESS?: string; // where the app runs. More than one: with commas in between.
  CLAUDE_ADDRESS?: string; // only to try the helper without Claude itself
}

// The most that one question can cost, whoever has the passcode. K's monthly limit
// in the Claude Console stops everything else.
const LIMITS = {
  sent: 12_000_000, // characters, photos included
  question: 8_000, // characters
  pictures: 4,
  searches: 5,
  pages: 6, // to open
  page_tokens: 8_000,
  answer_tokens: 16_000, // thinking included
  passcode: 12, // characters, at least
};

// The app has the words for these (src/claude/helper.ts).
export type Why = 'origin' | 'passcode' | 'setup' | 'size' | 'question' | 'key' | 'credit' | 'busy' | 'claude';
class No extends Error {
  constructor(readonly why: Why, readonly status: number, detail = '') { super(detail); }
}

type Block = Anthropic.Beta.BetaContentBlockParam;
interface Ask {
  question: string;
  pictures: string[]; // JPEG, in base64
  search: boolean;
  so_far: { content: Block[][]; container: string | null } | null; // when Claude took a break
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { origin: here, pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/') return about(here, env);

    // Another website gets to read that it is refused, and nothing else. So the app can
    // say what to change when K has moved it.
    const from = request.headers.get('origin');
    const headers: Record<string, string> = from ? { 'access-control-allow-origin': from, vary: 'origin' } : {};
    try {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
      }
      const ours = (env.APP_ADDRESS ?? '').split(',').map((address) => address.trim()).some((address) => URL.canParse(address) && new URL(address).origin === from);
      if (!ours) throw new No('origin', 403);
      const missing = notSet(env);
      if (missing) throw new No('setup', 500, missing);
      if (!same(request.headers.get('authorization') ?? '', `Bearer ${secret(env.PASSCODE)}`)) throw new No('passcode', 401);

      const claude = new Anthropic({ apiKey: secret(env.ANTHROPIC_API_KEY), ...(env.CLAUDE_ADDRESS && { baseURL: env.CLAUDE_ADDRESS }) });
      if (pathname === '/try') return Response.json({ model: (await claude.models.retrieve(env.MODEL)).display_name }, { headers });
      if (pathname !== '/ask') throw new No('question', 404);
      const answer = await askClaude(claude, env.MODEL, readAsk(await request.text()));
      // Passed on unread, which takes next to no computing time.
      return new Response(answer.body, { headers: { ...headers, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
    } catch (e) {
      const { why, status, message } = e instanceof No ? e : fromClaude(e);
      return Response.json({ error: why, detail: message }, { status, headers });
    }
  },
};

function askClaude(claude: Anthropic, model: string, { question, pictures, search, so_far }: Ask): Promise<Response> {
  const photos = pictures.map((data): Block => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
  return claude.beta.messages.create({
    model,
    max_tokens: LIMITS.answer_tokens,
    output_config: { effort: 'medium' },
    // When a safety check stops this model by mistake, another one answers.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [
      { role: 'user', content: [...photos, { type: 'text', text: question }] },
      // Claude goes on where it was when it gets its own words back unchanged.
      ...(so_far?.content ?? []).map((content) => ({ role: 'assistant' as const, content })),
    ],
    ...(search && {
      tools: [
        { type: 'web_search_20260318', name: 'web_search', max_uses: LIMITS.searches },
        { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: LIMITS.pages, max_content_tokens: LIMITS.page_tokens },
      ],
    }),
    ...(so_far?.container && { container: so_far.container }),
    stream: true,
  }).asResponse();
}

function readAsk(sent: string): Ask {
  if (sent.length > LIMITS.sent) throw new No('size', 413);
  let body: Partial<Ask> | null;
  try {
    body = JSON.parse(sent) as Partial<Ask> | null;
  } catch {
    throw new No('question', 400);
  }
  const { question, pictures = [], search = false, so_far = null } = body ?? {};
  // How every JPEG begins. Looking at the rest takes too long, and Claude does it anyway.
  const isPhoto = (p: unknown) => typeof p === 'string' && p.startsWith('/9j/');
  const isPause = so_far === null || (typeof so_far === 'object' && Array.isArray(so_far.content) && so_far.content.every(Array.isArray));
  if (typeof question !== 'string' || !question.trim() || !Array.isArray(pictures) || !pictures.every(isPhoto) || !isPause) throw new No('question', 400);
  if (question.length > LIMITS.question || pictures.length > LIMITS.pictures) throw new No('size', 413);
  return { question, pictures, search: search === true, so_far };
}

// Without the spaces that get pasted along
const secret = (value = '') => value.trim();

function notSet(env: Env): string | null {
  if (!secret(env.ANTHROPIC_API_KEY)) return 'ANTHROPIC_API_KEY is missing.';
  if (!secret(env.PASSCODE)) return 'PASSCODE is missing.';
  return secret(env.PASSCODE).length < LIMITS.passcode ? `PASSCODE is too short. It needs at least ${LIMITS.passcode} characters.` : null;
}

// Looks at every character, so how long it takes doesn't tell how many were right.
function same(a: string, b: string): boolean {
  let different = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}

function fromClaude(e: unknown): No {
  if (e instanceof Anthropic.APIConnectionError) return new No('busy', 503);
  if (!(e instanceof Anthropic.APIError)) return new No('claude', 502, e instanceof Error ? e.message : String(e));
  const said = (e.error as { error?: { message?: string } } | undefined)?.error?.message ?? e.message;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new No('key', 502, said);
  // A limit that K set, or credit that ran out, can come as an ordinary 400. Only the
  // words tell.
  if (e instanceof Anthropic.PaymentRequiredError || e.errorCode?.includes('spend_limit') || /usage limits|credit balance/i.test(said)) return new No('credit', 502, said);
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) return new No('busy', 503, said);
  return new No('claude', 502, said);
}

// What K sees when opening the helper's address in a browser
function about(here: string, env: Env): Response {
  const missing = notSet(env);
  const text = missing ? `Almost there. ${missing} Add it in Cloudflare, under Settings, Variables and Secrets.` : `The helper is ready. In the coffee app, go to Settings, Claude, and paste this address: <strong>${here}</strong>`;
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Coffee helper</title><body style="max-width: 32rem; margin: 3rem auto; padding: 0 1rem; font: 1.125rem/1.6 system-ui; color-scheme: light dark"><h1>Coffee helper</h1><p>${text}</p></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}
