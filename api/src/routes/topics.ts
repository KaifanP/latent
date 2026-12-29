import { Hono } from "hono";
import { asc } from "drizzle-orm";
import { getDb } from "../db/client";
import { topics } from "../db/schema";

export const topicsRoutes = new Hono();

topicsRoutes.get("/", async (c) => {
  const db = getDb();
  const rows = await db.select().from(topics).orderBy(asc(topics.sort));
  return c.json({
    topics: rows.map((t) => ({
      id: t.id,
      parent_id: t.parentId ?? undefined,
      name: t.name,
      sort: t.sort,
    })),
  });
});
