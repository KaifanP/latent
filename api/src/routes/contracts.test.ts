import { mockGemini } from "../test/gemini";
import { expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { createApp } from "../app";
import { closeDb, initDb } from "../db/client";
import { runMigrations } from "../db/migrate";
import { items, mergeSessions, topics } from "../db/schema";
import { rowToItem } from "../lib/item-mapper";
import { mediaTypeSchema } from "../schemas/contracts";

test("contract routes persist pins and merges and filter UTC new items", async () => {
  const restoreGemini = mockGemini();
  const previousUrl = process.env.DATABASE_URL;
  const previousSecret = process.env.JWT_SECRET;
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.JWT_SECRET;
  try {
    const db = await initDb();
    await runMigrations();
    // Exercise an existing database upgrade and repeated migrations.
    await db.execute(sql`ALTER TABLE items DROP COLUMN pinned_topic_id`);
    await db.execute(sql`ALTER TABLE items DROP COLUMN topic_classification_status`);
    await db.execute(sql`ALTER TABLE items DROP COLUMN topic_classification_confidence`);
    await db.execute(sql`ALTER TABLE items DROP COLUMN topic_classification_error`);
    await db.execute(sql`ALTER TABLE items DROP COLUMN topic_classification_version`);
    await runMigrations();
    await runMigrations();

    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const tomorrow = new Date(start.getTime() + 86_400_000);
    await db.insert(topics).values({ id: "topic", name: "Topic", sort: 1 });
    await db.insert(items).values([
      { id: "today", userId: "default-user", status: "ready", topicIds: ["topic"], createdAt: start.toISOString() },
      { id: "yesterday", userId: "default-user", status: "ready", topicIds: ["topic"], createdAt: new Date(start.getTime() - 1).toISOString() },
      { id: "tomorrow", userId: "default-user", createdAt: tomorrow.toISOString() },
      { id: "pending", userId: "default-user", createdAt: start.toISOString() },
      { id: "foreign", userId: "another-user", createdAt: start.toISOString() },
    ]);
    const app = createApp();
    const post = (path: string, body?: unknown) => app.request(`/api${path}`, {
      method: "POST",
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });

    for (const value of ["true", "1"]) {
      const response = await app.request(`/api/items?new_today=${value}&status=ready&topic_id=topic`);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.items.map((item: { id: string }) => item.id)).toEqual(["today"]);
      expect(body.items[0].is_new_today).toBe(true);
    }
    const all = await (await app.request("/api/items?new_today=false")).json();
    expect(all.items).toHaveLength(4);
    expect(all.items.find((item: { id: string }) => item.id === "yesterday").is_new_today).toBe(false);
    expect(all.items.find((item: { id: string }) => item.id === "tomorrow").is_new_today).toBe(false);
    expect((await app.request("/api/items?new_today=invalid")).status).toBe(400);
    const [today] = await db.select().from(items).where(eq(items.id, "today"));
    const offsetDate = start.toISOString().slice(0, 10) + "T01:00:00+02:00";
    expect(rowToItem({ ...today!, createdAt: offsetDate }).is_new_today).toBe(false);
    expect(mediaTypeSchema.options).toEqual(["image", "video", "audio", "other"]);

    expect((await post("/items/today/pin", { topic_id: "" })).status).toBe(400);
    const pinned = await post("/items/today/pin", { topic_id: "topic" });
    expect(pinned.status).toBe(200);
    expect((await pinned.json()).item.pinned_topic_id).toBe("topic");
    expect((await (await app.request("/api/items/today")).json()).pinned_topic_id).toBe("topic");
    const mismatch = await post("/items/today/unpin", { topic_id: "other" });
    expect(mismatch.status).toBe(400);
    expect((await mismatch.json()).code).toBe("VALIDATION_ERROR");
    expect((await (await app.request("/api/items/today")).json()).pinned_topic_id).toBe("topic");
    expect((await post("/items/today/unpin", { topic_id: "topic" })).status).toBe(200);
    await post("/items/today/pin", { topic_id: "topic" });
    const cleared = await post("/items/today/unpin");
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).item.pinned_topic_id).toBeUndefined();
    const [stored] = await db.select().from(items).where(eq(items.id, "today"));
    expect(stored!.pinnedTopicId).toBeNull();
    expect((await post("/items/today/unpin", {})).status).toBe(200);
    expect((await app.request("/api/items/today/unpin", { method: "POST", body: "{" })).status).toBe(400);
    for (const id of ["missing", "foreign"]) {
      expect((await post(`/items/${id}/pin`, { topic_id: "topic" })).status).toBe(404);
      expect((await post(`/items/${id}/unpin`)).status).toBe(404);
    }

    await db.insert(items).values(
      Array.from({ length: 22 }, (_, index) => ({
        id: `item_${index}`,
        userId: "default-user",
        title: `Item ${index}`,
        summary: "A ready image item.",
        mediaType: "image" as const,
        media: [{ url: "/media/seed.jpg", index: 0, type: "image" as const }],
        status: "ready" as const,
      })),
    );
    for (const count of [0, 1, 2, 20, 21]) {
      const itemIds = Array.from({ length: count }, (_, index) => `item_${index}`);
      const response = await post("/merge-sessions", { item_ids: itemIds });
      const body = await response.json();
      expect(response.status).toBe(count < 2 ? 400 : 201);
      if (count < 2) {
        expect(body.code).toBe("VALIDATION_ERROR");
      } else {
        expect(body.session.item_ids).toEqual(itemIds);
        expect(body.session.created_at).toBeString();
        if (count > 20) expect(body.warnings[0].code).toBe("ITEM_LIMIT");
        else expect(body.warnings).toBeUndefined();
        const [session] = await db.select().from(mergeSessions).where(eq(mergeSessions.id, body.session.id));
        expect(session!.itemIds).toEqual(itemIds);
      }
    }
    expect(await db.select().from(mergeSessions)).toHaveLength(3);
  } finally {
    restoreGemini();
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
}, 30_000);

test("item chat validates bodies, scopes users, and cites only real blocks", async () => {
  const restoreGemini = mockGemini();
  const previousUrl = process.env.DATABASE_URL;
  const previousSecret = process.env.JWT_SECRET;
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.JWT_SECRET;
  try {
    const db = await initDb();
    await runMigrations();
    await db.insert(items).values([
      {
        id: "chat", userId: "default-user", title: "Market walk", summary: "Coffee tips.",
        blocks: [
          { block_id: "intro", text: "Sunrise", timestamp_ms: 0 },
          { block_id: "tip", text: "Coffee", timestamp_ms: 45_000 },
          { block_id: "end", text: "Goodbye" },
        ],
      },
      { id: "untimed", userId: "default-user", blocks: [{ block_id: "text", text: "Travel notes" }] },
      { id: "empty", userId: "default-user" },
      { id: "keyframes", userId: "default-user", keyframes: [{ url: "/media/frame.jpg", timestamp_ms: 12_000 }] },
      { id: "foreign", userId: "another-user", blocks: [{ block_id: "private", text: "Private" }] },
    ]);
    const app = createApp();
    const post = (id: string, body: string | undefined = JSON.stringify({ message: "Summarize" })) =>
      app.request(`/api/items/${id}/chat`, {
        method: "POST", headers: { "content-type": "application/json" }, body,
      });

    const response = await post("chat");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["citations", "reply"]);
    expect(body.reply).toContain("Market walk");
    expect(body.reply).toContain("Coffee tips.");
    expect(body.citations).toEqual([
      { item_id: "chat", block_id: "intro", timestamp_ms: 0 },
      { item_id: "chat", block_id: "tip", timestamp_ms: 45_000 },
    ]);
    expect((await (await post("untimed")).json()).citations).toEqual([
      { item_id: "untimed", block_id: "text" },
    ]);
    for (const id of ["empty", "keyframes"]) {
      const result = await post(id);
      expect(result.status).toBe(200);
      expect((await result.json()).citations).toEqual([]);
    }
    for (const invalid of ["", "{", "null", "[]", "{}", '{"message":1}', '{"message":""}']) {
      const result = await post("chat", invalid);
      expect(result.status).toBe(400);
      expect((await result.json()).code).toBe("VALIDATION_ERROR");
    }
    for (const id of ["missing", "foreign"]) {
      const result = await post(id);
      expect(result.status).toBe(404);
      expect((await result.json()).code).toBe("NOT_FOUND");
    }
  } finally {
    restoreGemini();
    await closeDb();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
}, 30_000);
