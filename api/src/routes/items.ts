import { Hono } from "hono";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type {
  ChatHistoryResponse,
  ChatResponse,
  CreateItemResponse,
  Item,
  ListItemsResponse,
  PinItemResponse,
  PatchItemResponse,
} from "@latent/contracts";
import { getDb } from "../db/client";
import { chatMessages, items, mergeSessions, topics } from "../db/schema";
import { notFound, validationError, ApiException } from "../lib/errors";
import { generateItemReply } from "../lib/chat-reply";
import { rowToItem } from "../lib/item-mapper";
import { newChatMessage } from "../lib/merge-draft";
import {
  chatRequestSchema,
  completeItemRequestSchema,
  createItemRequestSchema,
  listItemsQuerySchema,
  pinItemRequestSchema,
  patchItemRequestSchema,
  unpinItemRequestSchema,
} from "../schemas/contracts";
import {
  completeIngest,
  runIngestForItem,
  scheduleIngest,
  type CreateIngestPayload,
} from "../services/ingest";
import { getUserId } from "../middleware/auth";
import { removeLocalMediaUrls } from "../services/media-storage";

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export const itemsRoutes = new Hono();

itemsRoutes.get("/", async (c) => {
  const parsed = listItemsQuerySchema.safeParse({
    status: c.req.query("status"),
    topic_id: c.req.query("topic_id"),
    new_today: c.req.query("new_today"),
  });
  if (!parsed.success) {
    throw validationError(parsed.error.message);
  }

  const { status, topic_id, new_today } = parsed.data;
  const db = getDb();
  const userId = getUserId(c);

  const conditions = [eq(items.userId, userId)];
  if (status) conditions.push(eq(items.status, status));
  if (topic_id) {
    conditions.push(sql`${items.topicIds} @> ${JSON.stringify([topic_id])}::jsonb`);
  }
  if (new_today) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    conditions.push(gte(items.createdAt, start.toISOString()));
    conditions.push(lt(items.createdAt, end.toISOString()));
  }

  const rows = await db
    .select()
    .from(items)
    .where(and(...conditions))
    .orderBy(sql`${items.createdAt} desc`);

  const body: ListItemsResponse = { items: rows.map(rowToItem) };
  return c.json(body);
});

itemsRoutes.post("/", async (c) => {
  const json = await c.req.json().catch(() => null);
  const parsed = createItemRequestSchema.safeParse(json);
  if (!parsed.success) {
    throw validationError(parsed.error.message);
  }

  const db = getDb();
  const userId = getUserId(c);
  const url = parsed.data.url.trim();
  const [existing] = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.url, url)))
    .limit(1);
  if (existing) {
    const duplicate: CreateItemResponse = { item: rowToItem(existing), duplicate: true };
    return c.json(duplicate, 200);
  }

  const id = newId("item");
  const now = new Date().toISOString();
  const payload: CreateIngestPayload = { ...parsed.data, url };

  await db.insert(items).values({
    id,
    url,
    status: "pending",
    linkStatus: "unknown",
    media: [],
    keyframes: [],
    blocks: [],
    missing: [],
    topicIds: [],
    tags: [],
    userId,
    ingestPayload: payload,
    createdAt: now,
    updatedAt: now,
  });

  scheduleIngest(id);

  const [row] = await db.select().from(items).where(eq(items.id, id)).limit(1);
  const body: CreateItemResponse = { item: rowToItem(row!) };
  return c.json(body, 201);
});

itemsRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Item not found");
  return c.json(rowToItem(row) satisfies Item);
});

itemsRoutes.delete("/:id", async (c) => {
  const db = getDb();
  const userId = getUserId(c);
  const scope = and(eq(items.id, c.req.param("id")), eq(items.userId, userId));
  const [existing] = await db.select().from(items).where(scope).limit(1);
  if (!existing) throw notFound("Item not found");

  const sessions = await db.select({ id: mergeSessions.id, itemIds: mergeSessions.itemIds })
    .from(mergeSessions).where(eq(mergeSessions.userId, userId));
  const affectedSessionIds = sessions
    .filter((session) => session.itemIds.includes(existing.id))
    .map((session) => session.id);

  await db.transaction(async (tx) => {
    await tx.delete(chatMessages).where(and(
      eq(chatMessages.itemId, existing.id),
      eq(chatMessages.userId, userId),
    ));
    if (affectedSessionIds.length) {
      await tx.delete(mergeSessions).where(inArray(mergeSessions.id, affectedSessionIds));
    }
    await tx.delete(items).where(scope);
  });

  const remaining = await db.select({ media: items.media, keyframes: items.keyframes }).from(items);
  const referenced = new Set(remaining.flatMap((item) => [
    ...item.media.map((media) => media.url),
    ...item.keyframes.map((frame) => frame.url),
  ]));
  const candidates = [
    ...existing.media.map((media) => media.url),
    ...existing.keyframes.map((frame) => frame.url),
  ].filter((url) => !referenced.has(url));
  await removeLocalMediaUrls(candidates);

  return c.body(null, 204);
});

itemsRoutes.patch("/:id", async (c) => {
  const parsed = patchItemRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw validationError(parsed.error.message);
  const db = getDb();
  const scope = and(eq(items.id, c.req.param("id")), eq(items.userId, getUserId(c)));
  const [existing] = await db.select().from(items).where(scope).limit(1);
  if (!existing) throw notFound("Item not found");
  if (parsed.data.topic_ids === undefined) {
    return c.json({ item: rowToItem(existing) } satisfies PatchItemResponse);
  }
  const topicIds = [...new Set(parsed.data.topic_ids)];
  if (topicIds.length) {
    const found = await db.select({ id: topics.id }).from(topics).where(inArray(topics.id, topicIds));
    if (found.length !== topicIds.length) throw validationError("topic_ids must reference existing topics");
  }
  const [row] = await db.update(items).set({
    topicIds,
    topicClassificationStatus: "skipped",
    topicClassificationConfidence: null,
    topicClassificationError: null,
    topicClassificationVersion: sql`${items.topicClassificationVersion} + 1`,
    updatedAt: new Date().toISOString(),
  }).where(scope).returning();
  if (!row) throw notFound("Item not found");
  return c.json({ item: rowToItem(row) } satisfies PatchItemResponse);
});

itemsRoutes.get("/:id/chat", async (c) => {
  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, c.req.param("id")), eq(items.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Item not found");

  const rows = await db
    .select()
    .from(chatMessages)
    .where(and(eq(chatMessages.itemId, row.id), eq(chatMessages.userId, userId)))
    .orderBy(asc(chatMessages.createdAt));
  const body: ChatHistoryResponse = {
    messages: rows.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      created_at: message.createdAt,
      citations: message.citations?.length ? message.citations : undefined,
    })),
  };
  return c.json(body);
});

itemsRoutes.post("/:id/chat", async (c) => {
  const parsed = chatRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw validationError(parsed.error.message);

  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, c.req.param("id")), eq(items.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Item not found");

  const item = rowToItem(row);
  const history = await db.select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages).where(and(eq(chatMessages.itemId, row.id), eq(chatMessages.userId, userId)))
    .orderBy(asc(chatMessages.createdAt));
  const userMsg = newChatMessage("user", parsed.data.message);
  const userMessageRow = {
    id: userMsg.id,
    itemId: row.id,
    userId,
    role: "user" as const,
    content: userMsg.content,
    citations: [],
    createdAt: userMsg.created_at,
  };
  let body: ChatResponse;
  try {
    body = await generateItemReply(item, parsed.data.message, history);
  } catch (error) {
    if (error instanceof ApiException) {
      await db.insert(chatMessages).values(userMessageRow);
    }
    throw error;
  }
  const assistantMsg = newChatMessage("assistant", body.reply, { citations: body.citations });
  await db.insert(chatMessages).values([
    userMessageRow,
    {
      id: assistantMsg.id,
      itemId: row.id,
      userId,
      role: "assistant",
      content: assistantMsg.content,
      citations: body.citations,
      createdAt: assistantMsg.created_at,
    },
  ]);
  return c.json(body);
});

itemsRoutes.post("/:id/pin", async (c) => {
  const parsed = pinItemRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw validationError(parsed.error.message);

  const db = getDb();
  const [topic] = await db.select().from(topics).where(eq(topics.id, parsed.data.topic_id)).limit(1);
  if (!topic) throw validationError("topic_id does not exist");

  const [row] = await db
    .update(items)
    .set({ pinnedTopicId: parsed.data.topic_id, updatedAt: new Date().toISOString() })
    .where(and(eq(items.id, c.req.param("id")), eq(items.userId, getUserId(c))))
    .returning();
  if (!row) throw notFound("Item not found");
  return c.json({ item: rowToItem(row) } satisfies PinItemResponse);
});

itemsRoutes.post("/:id/unpin", async (c) => {
  const rawBody = await c.req.text();
  let json: unknown = {};
  if (rawBody.length > 0) {
    try {
      json = JSON.parse(rawBody);
    } catch {
      throw validationError("Invalid JSON body");
    }
  }
  const parsed = unpinItemRequestSchema.safeParse(json);
  if (!parsed.success) throw validationError(parsed.error.message);

  const db = getDb();
  const scope = and(eq(items.id, c.req.param("id")), eq(items.userId, getUserId(c)));
  const topicId = parsed.data.topic_id;
  const [row] = await db
    .update(items)
    .set({ pinnedTopicId: null, updatedAt: new Date().toISOString() })
    .where(and(scope, topicId === undefined ? undefined : eq(items.pinnedTopicId, topicId)))
    .returning();
  if (!row) {
    const [existing] = await db.select({ id: items.id }).from(items).where(scope).limit(1);
    if (!existing) throw notFound("Item not found");
    throw validationError("topic_id does not match the item's pinned topic");
  }
  return c.json({ item: rowToItem(row) } satisfies PinItemResponse);
});

itemsRoutes.post("/:id/retry", async (c) => {
  const id = c.req.param("id");
  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Item not found");
  if (row.status !== "failed" && row.status !== "partial") {
    throw new ApiException(
      "VALIDATION_ERROR",
      "Retry only allowed for failed or partial items",
      400,
    );
  }
  await runIngestForItem(id);
  const [updated] = await db.select().from(items).where(eq(items.id, id)).limit(1);
  return c.json(rowToItem(updated!));
});

itemsRoutes.post("/:id/complete", async (c) => {
  const parsed = completeItemRequestSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw validationError(parsed.error.message);

  const id = c.req.param("id");
  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Item not found");
  await completeIngest(id, parsed.data);
  const [updated] = await db.select().from(items).where(eq(items.id, id)).limit(1);
  return c.json(rowToItem(updated!));
});
