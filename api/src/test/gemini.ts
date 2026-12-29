/** Test-only fixtures: never use a real credential or network request. */
export function geminiResponse(value: unknown): Response {
  return Response.json({ candidates: [{ finishReason: "STOP", content: {
    parts: [{ text: JSON.stringify(value) }],
  } }] });
}

export function mockGemini(respond?: (init: RequestInit) => Response | Promise<Response>): () => void {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only-placeholder";
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    if (respond) return respond(init!);
    const body = JSON.parse(String(init?.body));
    const prompt = body.contents[0].parts[0].text as string;
    const context = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    if (context.draft) return geminiResponse({
      title: "已修订 · 宇治",
      sections: [{
        kind: "theme",
        heading: "主题",
        body: "改去宇治散步",
        item_ids: [context.items[0].id],
      }],
    });
    if (context.existing_topics) return geminiResponse({ topics: [], confidence: 0 });
    return geminiResponse({
      reply: `${context.item.title ?? "Answer"}: ${context.item.summary ?? "No evidence available."}`,
      citation_block_ids: context.item.blocks.slice(0, 2).map((block: { block_id: string }) => block.block_id),
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  };
}
