import { mockGemini } from "../test/gemini";
import { waitForTopicClassification } from "../services/topic-classification";
import { afterEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { MergeDraft } from "@latent/contracts";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../app";
import { closeDb, initDb } from "../db/client";
import { runMigrations } from "../db/migrate";
import { chatMessages, items, mergeSessions, topics } from "../db/schema";
import { persistRemoteUrl, resetMediaHashCache } from "../services/media-storage";

async function withApi(run: (
  app: ReturnType<typeof createApp>,
  db: Awaited<ReturnType<typeof initDb>>,
) => Promise<void>) {
  const restoreGemini = mockGemini();
  const previousUrl = process.env.DATABASE_URL;
  const previousSecret = process.env.JWT_SECRET;
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.JWT_SECRET;
  try {
    const db = await initDb();
    await runMigrations();
    await db.insert(topics).values([
      { id: "topic_travel", name: "Travel", sort: 10 },
      { id: "topic_food", name: "Food", sort: 20 },
    ]);
    await db.insert(items).values([
      {
        id: "img_partial",
        userId: "default-user",
        url: "https://example.com/notes",
        title: "Partial image",
        summary: "Has summary",
        mediaType: "image",
        media: [],
        missing: ["media_sequence", "keyframes", "transcript_blocks"],
        status: "partial",
      },
      {
        id: "vid_partial",
        userId: "default-user",
        url: "https://example.com/vlog",
        title: "Partial video",
        summary: "Has summary",
        mediaType: "video",
        media: [{ url: "/media/thumb.jpg", index: 0, type: "video" }],
        missing: ["keyframes", "transcript_blocks"],
        status: "partial",
        blocks: [],
        keyframes: [],
      },
      {
        id: "ready_a",
        userId: "default-user",
        title: "Kyoto walk",
        summary: "Temples and tofu.",
        mediaType: "image",
        media: [{ url: "/media/a.jpg", index: 0, type: "image" }],
        status: "ready",
        blocks: [{ block_id: "temple", text: "Visit Shinnyo-do in the afternoon.", timestamp_ms: 0 }],
      },
      {
        id: "ready_b",
        userId: "default-user",
        title: "Osaka food",
        summary: "Takoyaki night market.",
        mediaType: "image",
        media: [{ url: "/media/b.jpg", index: 0, type: "image" }],
        status: "ready",
      },
      {
        id: "foreign",
        userId: "another-user",
        title: "Secret",
        status: "ready",
      },
    ]);
    await run(createApp(), db);
  } finally {
    await waitForTopicClassification();
    restoreGemini();
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
}

test("manual complete can ready an image without keyframes", async () => {
  await withApi(async (app) => {
    const res = await app.request("/api/items/img_partial/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Completed notes",
        summary: "Filled in by hand",
        text_snapshot: "Body text from the user.",
        media: [{ url: "/media/hand.jpg", index: 0, type: "image" }],
      }),
    });
    expect(res.status).toBe(200);
    const item = await res.json();
    expect(item.status).toBe("ready");
    expect(item.missing).toEqual([]);
    expect(item.title).toBe("Completed notes");
    expect(item.media).toHaveLength(1);
  });
}, 30_000);

test("video complete stays partial until a jumpable block or keyframe exists", async () => {
  await withApi(async (app) => {
    const stillPartial = await app.request("/api/items/vid_partial/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ summary: "Still no playback assets" }),
    });
    expect(stillPartial.status).toBe(200);
    expect((await stillPartial.json()).status).toBe("partial");

    const ready = await app.request("/api/items/vid_partial/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        summary: "Market morning",
        keyframes: [{ url: "/media/kf.jpg", timestamp_ms: 4000 }],
      }),
    });
    expect(ready.status).toBe(200);
    const item = await ready.json();
    expect(item.status).toBe("ready");
    expect(item.missing).toEqual([]);
  });
}, 30_000);

test("delete removes the item, chat history and merge sessions", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "latent-delete-"));
  const previousDir = process.env.MEDIA_LOCAL_DIR;
  process.env.MEDIA_LOCAL_DIR = dir;
  await writeFile(path.join(dir, "shared.jpg"), "shared");
  try {
    await withApi(async (app, db) => {
      const sharedMedia = [{ url: "/media/shared.jpg", index: 0, type: "image" as const }];
      await db.update(items).set({ media: sharedMedia }).where(eq(items.id, "ready_a"));
      await db.update(items).set({ media: sharedMedia }).where(eq(items.id, "ready_b"));
      await db.insert(chatMessages).values({
        id: "delete_chat",
        itemId: "ready_a",
        userId: "default-user",
        role: "user",
        content: "delete me",
      });
      await db.insert(mergeSessions).values({
        id: "delete_merge",
        itemIds: ["ready_a", "ready_b"],
        userId: "default-user",
      });

      const deleted = await app.request("/api/items/ready_a", { method: "DELETE" });
      expect(deleted.status).toBe(204);
      expect((await app.request("/api/items/ready_a")).status).toBe(404);
      expect(await db.select().from(chatMessages).where(eq(chatMessages.itemId, "ready_a"))).toEqual([]);
      expect(await db.select().from(mergeSessions).where(eq(mergeSessions.id, "delete_merge"))).toEqual([]);
      expect(await readFile(path.join(dir, "shared.jpg"), "utf8")).toBe("shared");

      expect((await app.request("/api/items/ready_b", { method: "DELETE" })).status).toBe(204);
      await expect(readFile(path.join(dir, "shared.jpg"))).rejects.toThrow();
      expect((await app.request("/api/items/ready_a", { method: "DELETE" })).status).toBe(404);
      expect((await app.request("/api/items/foreign", { method: "DELETE" })).status).toBe(404);
    });
  } finally {
    if (previousDir === undefined) delete process.env.MEDIA_LOCAL_DIR;
    else process.env.MEDIA_LOCAL_DIR = previousDir;
    await rm(dir, { recursive: true, force: true });
  }
}, 30_000);

test("merge create/get/revise persist a draft and reject foreign item ids", async () => {
  await withApi(async (app) => {
    const created = await app.request("/api/merge-sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ item_ids: ["ready_a", "ready_b"] }),
    });
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    expect(createdBody.session.draft.title).toContain("Kyoto walk");
    expect(createdBody.session.draft.sections.length).toBeGreaterThan(0);
    expect(JSON.stringify(createdBody.session.draft)).not.toContain("行程草案");
    expect(JSON.stringify(createdBody.session.draft)).not.toMatch(/\d{2}:00/);
    expect(createdBody.session.draft.sections.some((section: { item_ids?: string[] }) =>
      section.item_ids?.includes("ready_a") && section.item_ids?.includes("ready_b"),
    )).toBe(true);
    expect(createdBody.warnings).toBeUndefined();

    const got = await app.request(`/api/merge-sessions/${createdBody.session.id}`);
    expect(got.status).toBe(200);
    expect((await got.json()).session.item_ids).toEqual(["ready_a", "ready_b"]);

    const revised = await app.request(`/api/merge-sessions/${createdBody.session.id}/revise`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "把第一天改为去宇治" }),
    });
    expect(revised.status).toBe(200);
    const session = (await revised.json()).session;
    expect(session.draft.title).toContain("已修订");
    expect(session.messages).toHaveLength(2);
    expect(JSON.stringify(session.draft)).toContain("宇治");

    const invalid = await app.request("/api/merge-sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ item_ids: ["ready_a", "foreign"] }),
    });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).code).toBe("VALIDATION_ERROR");

    expect((await app.request("/api/merge-sessions/missing")).status).toBe(404);
  });
}, 30_000);

test("GET merge session normalizes stored legacy days into sections", async () => {
  await withApi(async (app, db) => {
    for (const sections of [undefined, []]) {
      const draft = {
        title: "Legacy draft",
        ...(sections === undefined ? {} : { sections }),
        days: [{
          title: "Saved material",
          entries: [{
            time: "",
            title: "Kyoto walk",
            description: "Temples and tofu.",
            item_id: "ready_a",
          }],
        }],
      };
      const id = sections === undefined ? "legacy_missing" : "legacy_empty";
      await db.insert(mergeSessions).values({
        id,
        userId: "default-user",
        itemIds: ["ready_a", "ready_b"],
        // Stored legacy JSON predates the required sections field.
        draft: draft as MergeDraft,
      });

      const response = await app.request(`/api/merge-sessions/${id}`);
      expect(response.status).toBe(200);
      expect((await response.json()).session.draft).toEqual({
        ...draft,
        sections: [{
          kind: "source",
          heading: "Saved material",
          body: "Kyoto walk：Temples and tofu.",
          item_ids: ["ready_a"],
        }],
      });
    }
  });
}, 30_000);

test("item chat persists history and answers from blocks", async () => {
  await withApi(async (app) => {
    const empty = await app.request("/api/items/ready_a/chat");
    expect(empty.status).toBe(200);
    expect((await empty.json()).messages).toEqual([]);

    const posted = await app.request("/api/items/ready_a/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "下午去哪座寺庙？" }),
    });
    expect(posted.status).toBe(200);
    const reply = await posted.json();
    expect(reply.reply).toContain("Kyoto walk");
    expect(reply.citations[0].block_id).toBe("temple");

    const history = await app.request("/api/items/ready_a/chat");
    const body = await history.json();
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe("user");
    expect(body.messages[1].role).toBe("assistant");
    expect(body.messages[1].citations[0].block_id).toBe("temple");
  });
}, 30_000);

test("media download failure does not store the URL string as a fake image", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "latent-media-"));
  const previous = process.env.MEDIA_LOCAL_DIR;
  const previousFetch = globalThis.fetch;
  process.env.MEDIA_LOCAL_DIR = dir;
  resetMediaHashCache();
  globalThis.fetch = (async () => {
    throw new Error("network down");
  }) as unknown as typeof fetch;
  try {
    const stored = await persistRemoteUrl("https://example.com/photo.jpg");
    expect(stored.url).toBe("https://example.com/photo.jpg");
    const files = await Array.fromAsync(
      new Bun.Glob("*").scan({ cwd: dir }),
    );
    expect(files).toEqual([]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previous === undefined) delete process.env.MEDIA_LOCAL_DIR;
    else process.env.MEDIA_LOCAL_DIR = previous;
    resetMediaHashCache();
    await rm(dir, { recursive: true, force: true });
  }
});

test("media download respects timeout and does not write a stub file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "latent-media-"));
  const previousDir = process.env.MEDIA_LOCAL_DIR;
  const previousTimeout = process.env.INGEST_FETCH_TIMEOUT_MS;
  const previousFetch = globalThis.fetch;
  process.env.MEDIA_LOCAL_DIR = dir;
  process.env.INGEST_FETCH_TIMEOUT_MS = "30";
  resetMediaHashCache();
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    return await new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        reject(err);
      });
    });
  }) as unknown as typeof fetch;
  try {
    const stored = await persistRemoteUrl("https://example.com/slow.jpg");
    expect(stored.url).toBe("https://example.com/slow.jpg");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDir === undefined) delete process.env.MEDIA_LOCAL_DIR;
    else process.env.MEDIA_LOCAL_DIR = previousDir;
    if (previousTimeout === undefined) delete process.env.INGEST_FETCH_TIMEOUT_MS;
    else process.env.INGEST_FETCH_TIMEOUT_MS = previousTimeout;
    resetMediaHashCache();
    await rm(dir, { recursive: true, force: true });
  }
});

test("successful jpeg persist uses image/jpeg and a .jpg extension", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "latent-media-"));
  const previousDir = process.env.MEDIA_LOCAL_DIR;
  const previousFetch = globalThis.fetch;
  process.env.MEDIA_LOCAL_DIR = dir;
  resetMediaHashCache();
  const jpeg = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALKAQb//2Q==",
    "base64",
  );
  globalThis.fetch = (async () =>
    new Response(jpeg, { headers: { "content-type": "image/jpeg" } })) as unknown as typeof fetch;
  try {
    const stored = await persistRemoteUrl("https://example.com/ok.jpg");
    expect(stored.url.startsWith("/media/")).toBe(true);
    expect(stored.url.endsWith(".jpg")).toBe(true);
    const filename = stored.url.replace("/media/", "");
    const buf = await readFile(path.join(dir, filename));
    expect(buf.subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))).toBe(true);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDir === undefined) delete process.env.MEDIA_LOCAL_DIR;
    else process.env.MEDIA_LOCAL_DIR = previousDir;
    resetMediaHashCache();
    await rm(dir, { recursive: true, force: true });
  }
});

afterEach(() => {
  resetMediaHashCache();
});
