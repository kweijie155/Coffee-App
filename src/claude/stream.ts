// Claude's answer, read while it comes in: what Claude is doing, the pages it finds,
// and in the end its words. The Claude API's documentation describes the form under
// "Streaming messages".
import { ClaudeProblem } from './problem';

export interface Page { url: string; name: string; opened: boolean }
export type Doing =
  | { step: 'thinking' }
  | { step: 'searching'; words: string }
  | { step: 'opening'; page: Page }
  | { step: 'writing' };
export interface Progress { doing: Doing; pages: Page[]; text: string }
export const START: Progress = { doing: { step: 'thinking' }, pages: [], text: '' };

// One piece of an answer: some text, a search, what it found.
export type Block = { type: string } & Record<string, any>;
export interface Answer {
  text: string;
  pages: Page[];
  paused: boolean; // Claude goes on when it gets content and container back
  content: Block[];
  container: string | null;
}
type Before = { content: Block[][]; container: string | null; pages: Page[] };

export const siteOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url);
// The same page can have its address written in several ways.
const plain = (url: string) => (URL.canParse(url) ? `${siteOf(url)}${new URL(url).pathname.replace(/\/+$/, '')}${new URL(url).search}`.toLowerCase() : url);
export const pageAt = (pages: Page[], url: string) => pages.find((p) => plain(p.url) === plain(url));

export async function readAnswer(body: ReadableStream<Uint8Array>, onProgress: (p: Progress) => void = () => {}, before: Before = { content: [], container: null, pages: [] }): Promise<Answer> {
  const content: Block[] = [];
  let { container, pages } = before;
  let { doing } = START;
  let typed = ''; // what a search or a page is asked with, as JSON
  let stop: string | null = null;
  let whole = false;

  const text = () => wordsOf([...before.content.flat(), ...content]);
  const show = (now: Doing = doing) => onProgress({ doing: (doing = now), pages, text: text() });
  const add = (page: Page) => {
    const known = pageAt(pages, page.url);
    pages = known ? pages.map((p) => (p === known ? { ...p, opened: p.opened || page.opened } : p)) : [...pages, page];
  };

  for await (const e of news(body)) {
    if (e.type === 'error') throw new ClaudeProblem(['overloaded_error', 'rate_limit_error', 'api_error', 'timeout_error'].includes(e.error?.type) ? 'busy' : 'claude', e.error?.message);
    if (e.type === 'message_start') container = e.message.container?.id ?? container;
    if (e.type === 'message_delta') {
      stop = e.delta.stop_reason;
      container = e.delta.container?.id ?? container;
    }
    if (e.type === 'message_stop') whole = true;

    if (e.type === 'content_block_start') {
      const block: Block = (content[e.index] = e.content_block);
      typed = '';
      if (block.type === 'thinking') show({ step: 'thinking' });
      if (block.type === 'text') show({ step: 'writing' });
      if (block.type === 'server_tool_use' && block.name === 'web_search') show({ step: 'searching', words: '' });
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const { url, title } of block.content) add({ url, name: title?.trim() || siteOf(url), opened: false });
        show();
      }
      if (block.type === 'web_fetch_tool_result' && block.content.type === 'web_fetch_result') {
        const { url, content: page } = block.content;
        add({ url, name: page.title?.trim() || siteOf(url), opened: true });
        show();
      }
    }
    const block = content[e.index];
    if (e.type === 'content_block_delta' && block) {
      const { delta } = e;
      if (delta.type === 'text_delta') block.text += delta.text;
      if (delta.type === 'citations_delta') block.citations = [...(block.citations ?? []), delta.citation];
      if (delta.type === 'thinking_delta') block.thinking += delta.thinking;
      if (delta.type === 'signature_delta') block.signature = delta.signature;
      if (delta.type === 'input_json_delta') typed += delta.partial_json;
      if (delta.type === 'text_delta') show();
    }
    if (e.type === 'content_block_stop' && block) {
      if (e.incomplete) content.length = e.index;
      else if (block.type === 'server_tool_use') {
        if (typed) block.input = JSON.parse(typed);
        if (block.name === 'web_search' && block.input.query) show({ step: 'searching', words: block.input.query });
        if (block.name === 'web_fetch' && block.input.url) {
          const { url } = block.input;
          show({ step: 'opening', page: pageAt(pages, url) ?? { url, name: siteOf(url), opened: false } });
        }
      }
    }
  }
  if (!whole) throw new ClaudeProblem('lost');
  if (stop === 'refusal') throw new ClaudeProblem('refused');
  if (stop === 'max_tokens' || stop === 'model_context_window_exceeded' || stop === 'server_timeout') throw new ClaudeProblem('cut');
  const paused = stop === 'pause_turn';
  if (!paused && !text().trim()) throw new ClaudeProblem('empty');
  return { text: text(), pages, paused, content: toSendBack(content), container };
}

// The answer stands after the last search. Before it, Claude may say what it is up to.
const isTool = (b: Block) => /tool_(use|result)$/.test(b.type);
const wordsOf = (content: Block[]) => content.slice(content.findLastIndex(isTool) + 1).map((b) => (b.type === 'text' ? b.text : '')).join('');

// When another model took over, it can't go on with what the first one left unfinished.
function toSendBack(content: Block[]): Block[] {
  const border = content.findLastIndex((b) => b.type === 'fallback');
  const finished = new Set(content.map((b) => b.tool_use_id));
  const readable = (b: Block) => !b.type.endsWith('thinking') && b.type !== 'tool_use' && (b.type !== 'server_tool_use' || finished.has(b.id));
  return content.filter((b, i) => i > border || readable(b));
}

// While Claude thinks, small signs of life keep coming. When even those stay away for
// this long, the connection is dead.
const QUIET_MS = 120_000;

// The events in the stream, one by one: lines that start with "data:", in JSON.
async function* news(body: ReadableStream<Uint8Array>): AsyncGenerator<Block> {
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
