import { expect, test } from "bun:test";
import { ensureContentScript } from "./content-script";

test("registration narrows legacy broad access to approved sites and removes revoked sites", async () => {
  const previous = globalThis.chrome;
  const updates: unknown[] = [];
  const queries: unknown[] = [];
  let granted = true;
  let removed = false;
  globalThis.chrome = {
    storage: { local: { get: async () => ({ pageOrigins: ["https://example.com/*"] }) } },
    permissions: { contains: async () => granted },
    scripting: {
      getRegisteredContentScripts: async () => [{ id: "latent-content", matches: ["https://*/*"] }],
      updateContentScripts: async (scripts: unknown) => { updates.push(scripts); },
      unregisterContentScripts: async () => { removed = true; },
      executeScript: async () => {},
    },
    tabs: { query: async (query: unknown) => { queries.push(query); return []; } },
  } as unknown as typeof chrome;
  try {
    await ensureContentScript();
    expect(updates).toEqual([[{ id: "latent-content", matches: ["https://example.com/*"] }]]);
    expect(queries).toEqual([{ url: ["https://example.com/*"] }]);
    granted = false;
    await ensureContentScript();
    expect(removed).toBe(true);
    expect(queries.length).toBe(1);
  } finally { globalThis.chrome = previous; }
});
