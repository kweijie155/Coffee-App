// Claude's answer, read while it comes in. The Claude API's documentation describes the
// form under "Streaming messages".
import { ClaudeProblem } from './problem';

const NOT_NOW = ['overloaded_error', 'rate_limit_error', 'api_error', 'timeout_error'];
const TOO_LONG = ['max_tokens', 'model_context_window_exceeded', 'server_timeout'];

export async function readAnswer(body: ReadableStream<Uint8Array>, onText: (text: string) => void = () => {}): Promise<string> {
  const parts: string[] = []; // what Claude thinks is a part of its own, without words
  let stop: string | null = null;
  let whole = false;
  for await (const e of news(body)) {
    if (e.type === 'error') throw new ClaudeProblem(NOT_NOW.includes(e.error?.type) ? 'busy' : 'claude', e.error?.message);
    if (e.type === 'message_delta') stop = e.delta.stop_reason;
    if (e.type === 'message_stop') whole = true;
    if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
      parts[e.index] = (parts[e.index] ?? '') + e.delta.text;
      onText(parts.join(''));
    }
    if (e.type === 'content_block_stop' && e.incomplete) parts.length = e.index; // it broke off, and comes again
  }
  if (!whole) throw new ClaudeProblem('lost');
  if (stop === 'refusal') throw new ClaudeProblem('refused');
  if (stop && TOO_LONG.includes(stop)) throw new ClaudeProblem('cut');
  const text = parts.join('');
  if (!text.trim()) throw new ClaudeProblem('empty');
  return text;
}

// While Claude thinks, small signs of life keep coming. When even those stay away for
// this long, the connection is dead.
const QUIET_MS = 120_000;

// The events in the stream, one by one: lines that start with "data:", in JSON.
async function* news(body: ReadableStream<Uint8Array>): AsyncGenerator<{ type: string } & Record<string, any>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  let quiet: ReturnType<typeof setTimeout> | undefined;
  try {
    for (;;) {
      const dead = new Promise<never>((_, no) => { quiet = setTimeout(() => no(new ClaudeProblem('lost')), QUIET_MS); });
      const { value, done } = await Promise.race([reader.read(), dead]);
      clearTimeout(quiet);
      if (done) return;
      const lines = (rest + decoder.decode(value, { stream: true })).split('\n');
      rest = lines.pop()!;
      for (const line of lines) if (line.startsWith('data:')) yield JSON.parse(line.slice(5));
    }
  } catch (e) {
    throw e instanceof TypeError ? new ClaudeProblem('lost', e.message) : e;
  } finally {
    clearTimeout(quiet);
    void reader.cancel().catch(() => {});
  }
}
