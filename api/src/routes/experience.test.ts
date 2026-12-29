import { expect, test } from "bun:test";
import { createApp } from "../app";
import { closeDb, initDb } from "../db/client";
import { runMigrations } from "../db/migrate";

async function withApi(run: (app: ReturnType<typeof createApp>) => Promise<void>) {
  const previousUrl = process.env.DATABASE_URL;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousSecret = process.env.JWT_SECRET;
  const previousFetch = globalThis.fetch;
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.JWT_SECRET;
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  try {
    await initDb();
    await runMigrations();
    await run(createApp());
  } finally {
    globalThis.fetch = previousFetch;
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
}

async function untilSettled(app: ReturnType<typeof createApp>, id: string) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const item = await (await app.request(`/api/items/${id}`)).json();
    if (item.status !== "pending") return item;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`item ${id} stayed pending`);
}

test("capabilities report the model without exposing a secret", async () => {
  await withApi(async (app) => {
    const missing = await app.request("/api/capabilities");
    expect(missing.status).toBe(200);
    expect(await missing.json()).toEqual({ llm: false });
    process.env.GEMINI_API_KEY = "test-only-placeholder";
    const ready = await app.request("/api/capabilities");
    const readyBody = await ready.json();
    expect(readyBody).toEqual({ llm: true });
    expect(JSON.stringify(readyBody)).not.toContain("test-only");
  });
});

test("capabilities expose the configured Web base independently from API", async () => {
  const app = createApp({ WEB_BASE_URL: "https://web.example/latent/" });
  const response = await app.request("/api/capabilities");
  expect((await response.json()).web_base_url).toBe("https://web.example/latent/");
});

test("a repeated URL returns the existing item instead of a new ingest", async () => {
  await withApi(async (app) => {
    const created = await app.request("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://example.com/article",
        client_snapshot: {
          title: "证据链",
          text_snapshot: "正文已经完整。",
          summary: "正文已经完整。",
          media_type: "other",
        },
      }),
    });
    expect(created.status).toBe(201);
    const first = await created.json();
    const again = await app.request("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/article" }),
    });
    expect(again.status).toBe(200);
    const duplicate = await again.json();
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.item.id).toBe(first.item.id);
  });
});

test("manual complete turns a text article ready and tells an image post it still needs pictures", async () => {
  await withApi(async (app) => {
    const article = await app.request("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/plain" }),
    });
    const articleId = (await article.json()).item.id as string;
    await untilSettled(app, articleId);
    const completed = await app.request(`/api/items/${articleId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "没有主图的文章",
        text_snapshot: "标题和正文都在，不需要图片。",
      }),
    });
    const articleItem = await completed.json();
    expect(articleItem.status).toBe("ready");
    expect(articleItem.missing).toEqual([]);

    const image = await app.request("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://example.com/album",
        client_snapshot: { title: "图片帖", summary: "配文", media_type: "image" },
      }),
    });
    const imageId = (await image.json()).item.id as string;
    const settled = await untilSettled(app, imageId);
    expect(settled.status).toBe("partial");
    expect(settled.missing).toEqual(["media_sequence"]);
    const saved = await app.request(`/api/items/${imageId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "图片帖", summary: "配文" }),
    });
    const imageItem = await saved.json();
    expect(imageItem.status).toBe("partial");
    expect(imageItem.missing).toEqual(["media_sequence"]);
  });
});
