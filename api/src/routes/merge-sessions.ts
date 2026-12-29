import { Hono } from "hono";
import { and, eq, inArray } from "drizzle-orm";
import {
  ITEM_SELECT_SOFT_LIMIT,
  type CreateMergeSessionResponse,
  type GetMergeSessionResponse,
  type MergeSession,
  type ReviseMergeSessionResponse,
} from "@latent/contracts";
import { getDb } from "../db/client";
import { items, mergeSessions } from "../db/schema";
import { notFound, validationError } from "../lib/errors";
import { rowToItem } from "../lib/item-mapper";
import { buildMergeDraft, newChatMessage, normalizeMergeDraft, reviseMergeDraft } from "../lib/merge-draft";
import { getUserId } from "../middleware/auth";
import {
  createMergeSessionRequestSchema,
  reviseMergeSessionRequestSchema,
} from "../schemas/contracts";

export const mergeSessionsRoutes = new Hono();

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function rowToSession(row: typeof mergeSessions.$inferSelect): MergeSession {
  return {
    id: row.id,
    item_ids: row.itemIds,
    thread_id: row.threadId ?? undefined,
    created_at: row.createdAt,
    updated_at: row.updatedAt ?? undefined,
    draft: row.draft ? normalizeMergeDraft(row.draft) : undefined,
    messages: row.messages ?? [],
    warnings: row.warnings ?? undefined,
  };
}

async function loadOwnedItems(userId: string, itemIds: string[]) {
  const rows = await getDb()
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), inArray(items.id, itemIds)));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const missing = itemIds.filter((id) => !byId.has(id));
  if (missing.length) {
    throw validationError(`Unknown or unauthorized item_ids: ${missing.join(", ")}`);
  }
  return itemIds.map((id) => rowToItem(byId.get(id)!));
}

mergeSessionsRoutes.post("/", async (c) => {
  const parsed = createMergeSessionRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw validationError(parsed.error.message);

  const userId = getUserId(c);
  const owned = await loadOwnedItems(userId, parsed.data.item_ids);
  const draft = buildMergeDraft(owned);
  const warnings =
    parsed.data.item_ids.length > ITEM_SELECT_SOFT_LIMIT
      ? [
          {
            code: "ITEM_LIMIT" as const,
            message: `Selection exceeds the recommended limit of ${ITEM_SELECT_SOFT_LIMIT} items.`,
          },
        ]
      : undefined;
  const now = new Date().toISOString();
  const [row] = await getDb()
    .insert(mergeSessions)
    .values({
      id: newId("merge"),
      itemIds: parsed.data.item_ids,
      userId,
      draft,
      warnings,
      messages: [],
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const body: CreateMergeSessionResponse = {
    session: rowToSession(row!),
  };
  if (warnings) body.warnings = warnings;
  return c.json(body, 201);
});

mergeSessionsRoutes.get("/:id", async (c) => {
  const [row] = await getDb()
    .select()
    .from(mergeSessions)
    .where(and(eq(mergeSessions.id, c.req.param("id")), eq(mergeSessions.userId, getUserId(c))))
    .limit(1);
  if (!row) throw notFound("Merge session not found");
  const body: GetMergeSessionResponse = { session: rowToSession(row) };
  return c.json(body);
});

mergeSessionsRoutes.post("/:id/revise", async (c) => {
  const parsed = reviseMergeSessionRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw validationError(parsed.error.message);

  const db = getDb();
  const userId = getUserId(c);
  const [row] = await db
    .select()
    .from(mergeSessions)
    .where(and(eq(mergeSessions.id, c.req.param("id")), eq(mergeSessions.userId, userId)))
    .limit(1);
  if (!row) throw notFound("Merge session not found");

  const current = row.draft?.sections?.length
    ? row.draft
    : row.draft ?? { title: "整理草稿", sections: [] };
  const owned = await loadOwnedItems(userId, row.itemIds);
  const draft = await reviseMergeDraft(current, parsed.data.message, owned);
  const messages = [
    ...(row.messages ?? []),
    newChatMessage("user", parsed.data.message),
    newChatMessage("assistant", `已根据「${parsed.data.message.slice(0, 80)}」更新草案。`),
  ];
  const [updated] = await db
    .update(mergeSessions)
    .set({
      draft,
      messages,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(mergeSessions.id, row.id))
    .returning();

  const body: ReviseMergeSessionResponse = { session: rowToSession(updated!) };
  return c.json(body);
});
