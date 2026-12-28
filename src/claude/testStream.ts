// Made-up answers of Claude for the tests, in the form the API sends them.
type Event = { type: string } & Record<string, unknown>;

export const events = (...list: Event[]) => list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');

export const start = (): Event => ({ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } });

export const delta = { text: (text: string) => ({ type: 'text_delta', text }) };

export const block = (index: number, content_block: Event, ...deltas: Event[]): Event[] => [
  { type: 'content_block_start', index, content_block }, ...deltas.map((d) => ({ type: 'content_block_delta', index, delta: d })), { type: 'content_block_stop', index },
];

export const done = (stop_reason = 'end_turn'): Event[] => [
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } }, { type: 'message_stop' },
];

export function streamOf(text: string, size = 100_000): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(at, (at += size)));
    },
  });
}

export const BAG = 'Roaster: Paper Boat Coffee\nCoffee: Kochere\nCountry: Ethiopia\nProcess: Washed';

// What is on a bag, as Claude gives it: it thinks first, then it writes.
export const bagRead = (text = BAG) => events(
  start(),
  ...block(0, { type: 'thinking', thinking: '', signature: '' }, { type: 'signature_delta', signature: 'signed' }),
  ...block(1, { type: 'text', text: '' }, delta.text(text.slice(0, 20)), delta.text(text.slice(20))),
  ...done(),
);
