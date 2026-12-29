import { expect, test } from "bun:test";
import type { RuntimeMessage } from "@/shared/protocol";

test("open workspace handles explicit Web, discovered Web and legacy local settings", async () => {
  const previousChrome = globalThis.chrome;
  const previousFetch = globalThis.fetch;
  let settings: Record<string, unknown> = { apiBaseUrl: "http://127.0.0.1:3000/api", webBaseUrl: "http://127.0.0.1:5174" };
  let listener: (message: RuntimeMessage, sender: unknown, respond: (result: unknown) => void) => void;
  const urls: string[] = [];
  globalThis.chrome = {
    storage: { local: { get: async () => settings } },
    runtime: { onMessage: { addListener: (handler: typeof listener) => { listener = handler; } } },
    permissions: { onRemoved: { addListener: () => {} } },
    tabs: { create: async ({ url }: { url: string }) => { urls.push(url); } },
  } as unknown as typeof chrome;
  globalThis.fetch = (async () => new Response(JSON.stringify({ llm: false, web_base_url: "https://web.example/latent/" }))) as typeof fetch;
  try {
    await import("./index");
    const open = (path: string) => new Promise((resolve) => listener({ type: "OPEN_STUDIO", path }, {}, resolve));
    await open("/items/saved");
    settings = { apiBaseUrl: "http://127.0.0.1:3000/api" };
    await open("/import?highlight=one,two");
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    await open("/import");
    expect(urls).toEqual(["http://127.0.0.1:5174/items/saved", "https://web.example/latent/import?highlight=one,two", "http://127.0.0.1:5173/import"]);
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.fetch = previousFetch;
  }
});
