import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { closeDb, initDb } from "../db/client";
import { runMigrations } from "../db/migrate";
import { items, topics } from "../db/schema";
import { pendingIngestJobs } from "../services/ingest-queue";
import { waitForTopicClassification } from "../services/topic-classification";
import { geminiResponse, mockGemini } from "../test/gemini";

async function drainJobs() {
  const deadline = Date.now() + 5000;
  while (pendingIngestJobs()) {
    if (Date.now() > deadline) throw new Error("Ingest queue did not drain");
    await Bun.sleep(5);
  }
  await waitForTopicClassification();
}

async function withApi(run: (app: ReturnType<typeof createApp>, db: Awaited<ReturnType<typeof initDb>>) => Promise<void>) {
  const previousUrl = process.env.DATABASE_URL;
  const previousSecret = process.env.JWT_SECRET;
  const restore = mockGemini();
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.JWT_SECRET;
  try {
    const db = await initDb();
    await runMigrations();
    await db.insert(topics).values({ id: "science", name: "Science", sort: 1 });
    await db.insert(items).values([
      { id: "a", userId: "default-user", status: "ready", summary: "Physics notes", pinnedTopicId: "science",
        blocks: [{ block_id: "b1", text: "Light propagates", timestamp_ms: 0 }],
        media: [{ url: "/media/a.jpg", index: 0, type: "image" }] },
      { id: "b", userId: "default-user", status: "ready", summary: "Biology notes" },
      { id: "empty", userId: "default-user" },
    ]);
    await run(createApp(), db);
  } finally {
    await drainJobs();
    restore();
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
}

function send(app: ReturnType<typeof createApp>, path: string, body: unknown, method = "POST") {
  return app.request(`/api${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

test("missing key hard-fails chat/revise; ingest and complete succeed with pollable classification failure", async () => {
  await withApi(async (app, db) => {
    delete process.env.GEMINI_API_KEY;
    const created = await send(app, "/merge-sessions", { item_ids: ["a", "b"] });
    expect(created.status).toBe(201);
    const initial = (await created.json()).session;
    for (const route of ["/items/a/chat", `/merge-sessions/${initial.id}/revise`]) {
      const response = await send(app, route, { message: "Explain" });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ code: "LLM_NOT_CONFIGURED", message: "Gemini is not configured" });
    }
    expect((await (await app.request("/api/items/a/chat")).json()).messages).toMatchObject([
      { role: "user", content: "Explain" },
    ]);
    expect((await (await app.request(`/api/merge-sessions/${initial.id}`)).json()).session).toEqual(initial);
    const complete = await send(app, "/items/b/complete", { summary: "Biology notes" });
    expect(complete.status).toBe(200);
    expect((await complete.json()).status).toBe("partial");
    const ingest = await send(app, "/items", { url: "https://example.com/science", client_snapshot: {
      title: "Science", summary: "Physics notes", media: [{ url: "/media/a.jpg", type: "image", index: 0 }],
    } });
    expect(ingest.status).toBe(201);
    const id = (await ingest.json()).item.id;
    await drainJobs();
    for (const itemId of ["b", id]) {
      const item = await (await app.request(`/api/items/${itemId}`)).json();
      expect(item.topic_classification_status).toBe("failed");
      expect(item.topic_classification_error).toBe("LLM_NOT_CONFIGURED");
      expect(item.topic_classification_confidence).toBeUndefined();
      expect(item.topic_ids).toEqual([]);
      expect(item.status).toBe(itemId === "b" ? "partial" : "ready");
    }
    expect(await db.select().from(topics)).toHaveLength(1);
  });
}, 30_000);

test("chat drops unknown citations while preserving real replies and valid citations", async () => {
  await withApi(async (app) => {
    for (const [itemId, ids, citations] of [
      ["a", ["nonexistent"], []],
      ["a", ["unknown", "b1", "b1", "other"], [{ item_id: "a", block_id: "b1", timestamp_ms: 0 }]],
      ["b", ["b1", "nonexistent"], []],
    ] as const) {
      const before = (await (await app.request(`/api/items/${itemId}/chat`)).json()).messages;
      const restore = mockGemini(() => geminiResponse({ reply: "Actual Gemini reply", citation_block_ids: ids }));
      try {
        const response = await send(app, `/items/${itemId}/chat`, { message: "Explain" });
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ reply: "Actual Gemini reply", citations });
        const messages = (await (await app.request(`/api/items/${itemId}/chat`)).json()).messages;
        expect(messages).toHaveLength(before.length + 2);
        expect(messages.slice(-2)).toMatchObject([
          { role: "user", content: "Explain" },
          { role: "assistant", content: "Actual Gemini reply" },
        ]);
        expect(messages.at(-1).citations ?? []).toEqual(citations);
      } finally { restore(); }
    }
  });
}, 30_000);

test("chat failures persist only the question; invalid merge sources still fail without fake success", async () => {
  await withApi(async (app) => {
    const initial = (await (await send(app, "/merge-sessions", { item_ids: ["a", "b"] })).json()).session;
    expect((await send(app, "/items/a/chat", { message: "First question" })).status).toBe(200);
    const initialMessages = (await (await app.request("/api/items/a/chat")).json()).messages;
    const failedQuestions: string[] = [];
    for (const respond of [
      () => geminiResponse({ reply: "", citation_block_ids: [] }),
      () => geminiResponse({ reply: "   ", citation_block_ids: [] }),
      () => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "invalid JSON" }] } }] }),
      () => new Response("unavailable", { status: 503 }),
    ]) {
      const question = `Failed question ${failedQuestions.length + 1}`;
      const restore = mockGemini(respond);
      try {
        const response = await send(app, "/items/a/chat", { message: question });
        expect(response.status).toBe(502);
        expect((await response.json()).code).toBe("LLM_UPSTREAM");
        failedQuestions.push(question);
        const messages = (await (await app.request("/api/items/a/chat")).json()).messages;
        expect(messages).toHaveLength(initialMessages.length + failedQuestions.length);
        expect(messages.slice(0, initialMessages.length)).toEqual(initialMessages);
        expect(messages.slice(initialMessages.length)).toMatchObject(
          failedQuestions.map((content) => ({ role: "user", content })),
        );
      } finally { restore(); }
    }
    const beforeInvalid = (await (await app.request("/api/items/a/chat")).json()).messages;
    expect((await send(app, "/items/a/chat", { message: "" })).status).toBe(400);
    expect((await send(app, "/items/missing/chat", { message: "Explain" })).status).toBe(404);
    expect((await (await app.request("/api/items/a/chat")).json()).messages).toEqual(beforeInvalid);
    const restore = mockGemini(() => geminiResponse({ title: "Invalid", sections: [{
      kind: "theme", heading: "主题", body: "Invalid", item_ids: ["unknown"],
    }] }));
    try {
      const response = await send(app, `/merge-sessions/${initial.id}/revise`, { message: "Revise" });
      expect(response.status).toBe(502);
      expect((await response.json()).code).toBe("LLM_UPSTREAM");
    } finally { restore(); }
    const unavailable = mockGemini(() => new Response("unavailable", { status: 503 }));
    try {
      for (const route of [`/merge-sessions/${initial.id}/revise`]) {
        const response = await send(app, route, { message: "Explain" });
        expect(response.status).toBe(502);
        expect((await response.json()).code).toBe("LLM_UPSTREAM");
      }
    } finally { unavailable(); }
    expect((await (await app.request("/api/items/a/chat")).json()).messages).toEqual(beforeInvalid);
    expect((await (await app.request(`/api/merge-sessions/${initial.id}`)).json()).session).toEqual(initial);
  });
}, 30_000);

test("classification reuses/creates topics, exposes exact fields, and PATCH overwrites independently of pins", async () => {
  await withApi(async (app, db) => {
    const restore = mockGemini(() => geminiResponse({ topics: ["science", "Technology", "Technology"], confidence: 0.92 }));
    try {
      expect((await send(app, "/items/a/complete", { notes: "Technical notes" })).status).toBe(200);
      await drainJobs();
      const item = await (await app.request("/api/items/a")).json();
      expect(item.topic_classification_status).toBe("ready");
      expect(item.topic_classification_confidence).toBe(0.92);
      expect(item.topic_classification_error).toBeUndefined();
      expect(item.topic_ids).toHaveLength(2);
      expect(item.topic_ids).toContain("science");
      expect(await db.select().from(topics)).toHaveLength(2);
      const ingested = await send(app, "/items", { url: "https://example.com/technology", client_snapshot: {
        summary: "Technical notes", media: [{ url: "/media/a.jpg", index: 0, type: "image" }],
      } });
      expect(ingested.status).toBe(201);
      const ingestedId = (await ingested.json()).item.id;
      await drainJobs();
      const ready = await (await app.request(`/api/items/${ingestedId}`)).json();
      expect(ready.status).toBe("ready");
      expect(ready.topic_classification_status).toBe("ready");
      expect(ready.topic_ids).toEqual(item.topic_ids);
      expect(await db.select().from(topics)).toHaveLength(2);
      const listed = (await (await app.request("/api/items?topic_id=science")).json()).items;
      expect(listed.find((row: { id: string }) => row.id === "a").topic_classification_status).toBe("ready");
      expect(Object.keys(item).some((key) => key.includes("topicClassification"))).toBe(false);
      const noOp = await send(app, "/items/a", {}, "PATCH");
      expect((await noOp.json()).item.topic_ids).toEqual(item.topic_ids);
      const patched = await send(app, "/items/a", { topic_ids: ["science"] }, "PATCH");
      expect(patched.status).toBe(200);
      const body = await patched.json();
      expect(Object.keys(body)).toEqual(["item"]);
      expect(body.item.topic_ids).toEqual(["science"]);
      expect(body.item.pinned_topic_id).toBe("science");
      expect(body.item.topic_classification_status).toBe("skipped");
      expect(body.item.topic_classification_confidence).toBeUndefined();
      expect((await send(app, "/items/a", { topic_ids: ["missing"] }, "PATCH")).status).toBe(400);
      expect((await send(app, "/items/a", { topic_ids: "science" }, "PATCH")).status).toBe(400);
      expect((await send(app, "/items/missing", { topic_ids: [] }, "PATCH")).status).toBe(404);
      const cleared = await send(app, "/items/a", { topic_ids: [] }, "PATCH");
      expect((await cleared.json()).item.topic_ids).toEqual([]);
    } finally { restore(); }
  });
}, 30_000);

test("classification rejects invalid responses and clears stale metadata on recovery", async () => {
  await withApi(async (app) => {
    for (const response of [() => new Response("unavailable", { status: 500 }), () => geminiResponse({ topics: ["Invented"], confidence: 2 })]) {
      const restore = mockGemini(response);
      try {
        expect((await send(app, "/items/a/complete", {})).status).toBe(200);
        await drainJobs();
        const item = await (await app.request("/api/items/a")).json();
        expect(item.topic_classification_status).toBe("failed");
        expect(item.topic_classification_error).toBe("LLM_UPSTREAM");
        expect(item.topic_ids).toEqual([]);
      } finally { restore(); }
    }
    const restore = mockGemini(() => geminiResponse({ topics: ["Science"], confidence: 0.8 }));
    try {
      await send(app, "/items/a/complete", {});
      await drainJobs();
      const item = await (await app.request("/api/items/a")).json();
      expect(item.topic_classification_status).toBe("ready");
      expect(item.topic_classification_error).toBeUndefined();
    } finally { restore(); }
  });
}, 30_000);

test("manual PATCH wins over an in-flight classifier and stale jobs create no topics", async () => {
  await withApi(async (app, db) => {
    let release!: (response: Response) => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => { started = resolve; });
    const restore = mockGemini(() => { started(); return new Promise<Response>((resolve) => { release = resolve; }); });
    try {
      const response = await send(app, "/items/a/complete", {});
      expect(response.status).toBe(200);
      await waiting;
      expect((await (await app.request("/api/items/a")).json()).topic_classification_status).toBe("pending");
      expect((await send(app, "/items/a", { topic_ids: ["science"] }, "PATCH")).status).toBe(200);
    } finally {
      release(geminiResponse({ topics: ["Stale topic"], confidence: 0.9 }));
      await drainJobs();
      restore();
    }
    const [item] = await db.select().from(items).where(eq(items.id, "a"));
    expect(item!.topicIds).toEqual(["science"]);
    expect(item!.topicClassificationStatus).toBe("skipped");
    expect(await db.select().from(topics)).toHaveLength(1);
  });
}, 30_000);

test("unusable complete and partial ingest skip classification without calling Gemini", async () => {
  await withApi(async (app) => {
    let calls = 0;
    const restore = mockGemini(() => { calls++; return geminiResponse({ topics: [], confidence: 0 }); });
    const geminiFetch = globalThis.fetch;
    globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
      if (String(url) === "https://example.com/notes") {
        return new Response("<html><body></body></html>", {
          headers: { "content-type": "text/html" },
        });
      }
      return geminiFetch(url as string, init);
    }) as typeof fetch;
    try {
      await send(app, "/items/empty/complete", {});
      const created = await send(app, "/items", { url: "https://example.com/notes", client_snapshot: { title: "Only a title" } });
      const id = (await created.json()).item.id;
      await drainJobs();
      expect(calls).toBe(0);
      for (const itemId of ["empty", id]) {
        const item = await (await app.request(`/api/items/${itemId}`)).json();
        expect(item.topic_classification_status).toBe("skipped");
      }
    } finally { restore(); }
  });
}, 30_000);


test("a newer completion invalidates old classification results and uses updated content", async () => {
  await withApi(async (app, db) => {
    let release!: (response: Response) => void;
    let started!: () => void;
    let calls = 0;
    let latestPrompt = "";
    const waiting = new Promise<void>((resolve) => { started = resolve; });
    const restore = mockGemini((init) => {
      calls++;
      if (calls === 1) {
        started();
        return new Promise<Response>((resolve) => { release = resolve; });
      }
      latestPrompt = JSON.parse(String(init.body)).contents[0].parts[0].text;
      return geminiResponse({ topics: ["Science"], confidence: 0.95 });
    });
    try {
      await send(app, "/items/a/complete", { summary: "Old content" });
      await waiting;
      await send(app, "/items/a/complete", { summary: "Updated physics content" });
    } finally {
      release(geminiResponse({ topics: ["Stale topic"], confidence: 0.5 }));
      await drainJobs();
      restore();
    }
    const item = await (await app.request("/api/items/a")).json();
    expect(item.topic_ids).toEqual(["science"]);
    expect(item.topic_classification_confidence).toBe(0.95);
    expect(latestPrompt).toContain("Updated physics content");
    expect(await db.select().from(topics)).toHaveLength(1);
  });
}, 30_000);
