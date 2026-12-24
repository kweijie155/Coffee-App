// Made-up answers of Claude for the tests, in the form the API sends them.
type Event = { type: string } & Record<string, unknown>;

export const events = (...list: Event[]) => list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');

export const start = (): Event => ({ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, stop_details: null, container: null, usage: { input_tokens: 900, output_tokens: 1 } } });

export const delta = {
  text: (text: string) => ({ type: 'text_delta', text }),
  json: (partial_json: string) => ({ type: 'input_json_delta', partial_json }),
  signature: (signature: string) => ({ type: 'signature_delta', signature }),
  citation: (url: string) => ({ type: 'citations_delta', citation: { type: 'web_search_result_location', url, title: 'Kochere', encrypted_index: 'abc', cited_text: '15 g' } }),
};

export const block = (index: number, content_block: Event, ...deltas: Event[]): Event[] => [
  { type: 'content_block_start', index, content_block }, ...deltas.map((d) => ({ type: 'content_block_delta', index, delta: d })), { type: 'content_block_stop', index },
];

export const done = (stop_reason = 'end_turn', container: string | null = null): Event[] => [
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null, stop_details: null, container: container && { id: container, expires_at: '2026-12-24T12:00:00Z' } }, usage: { output_tokens: 500 }, context_management: null }, { type: 'message_stop' },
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

export const RECIPE = 'Recipe: Filter\nBy: Paper Boat Coffee\nLink: https://paperboat.example/coffee/kochere\nFor: this coffee\nCoffee: 15 g\nWater: 250 g\nTemperature: 94 C\nGrinder: Comandante C40\nGrind: 24 clicks\nTime: 2:45\n0:00 Pour to 50 g\n0:40 Pour to 150 g\n1:20 Pour to 250 g';

// One search, one page that opens, one that doesn't, then the recipe
export function recipeSearch({ stop = 'end_turn', text = RECIPE } = {}): string {
  const thinking = (index: number) => block(index, { type: 'thinking', thinking: '', signature: '' }, delta.signature(`signed-${index}`));
  const found = [['https://paperboat.example/coffee/kochere', 'Kochere - Paper Boat Coffee'], ['https://www.brewnotes.example/v60', '']].map(([url, title]) => ({ type: 'web_search_result', url, title, encrypted_content: 'EqgfCio', page_age: null }));
  return events(
    start(),
    ...thinking(0),
    ...block(1, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }, delta.json(''), delta.json('{"query":"paper boat'), delta.json(' kochere v60 recipe"}')),
    ...block(2, { type: 'web_search_tool_result', tool_use_id: 's1', content: found, caller: { type: 'direct' } }),
    ...thinking(3),
    ...block(4, { type: 'server_tool_use', id: 's2', name: 'web_fetch', input: {} }, delta.json('{"url":"https://paperboat.example/coffee/kochere/"}')),
    ...block(5, { type: 'web_fetch_tool_result', tool_use_id: 's2', content: { type: 'web_fetch_result', url: 'https://paperboat.example/coffee/kochere', content: { type: 'document', source: { type: 'text', media_type: 'text/plain', data: 'Our recipe' }, title: 'Kochere', citations: null }, retrieved_at: null } }),
    ...thinking(6),
    ...block(7, { type: 'server_tool_use', id: 's3', name: 'web_fetch', input: {} }, delta.json('{"url":"https://www.brewnotes.example/v60"}')),
    ...block(8, { type: 'web_fetch_tool_result', tool_use_id: 's3', content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' } }),
    ...thinking(9),
    ...block(10, { type: 'text', text: '', citations: [] }, delta.text(text.slice(0, 60)), delta.citation('https://paperboat.example/coffee/kochere'), delta.text(text.slice(60))),
    ...done(stop, 'container_1'),
  );
}
