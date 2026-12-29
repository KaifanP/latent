import type { Item } from "@latent/contracts";
import type { items } from "../db/schema";

type ItemRow = typeof items.$inferSelect;

export function rowToItem(row: ItemRow): Item {
  return {
    id: row.id,
    url: row.url ?? undefined,
    title: row.title ?? undefined,
    summary: row.summary ?? undefined,
    text_snapshot: row.textSnapshot ?? undefined,
    notes: row.notes ?? undefined,
    media_type: (row.mediaType as Item["media_type"]) ?? undefined,
    media: row.media ?? [],
    keyframes: row.keyframes ?? [],
    blocks: row.blocks ?? [],
    missing: row.missing ?? [],
    status: row.status as Item["status"],
    link_status: row.linkStatus as Item["link_status"],
    topic_ids: row.topicIds ?? [],
    topic_classification_status: row.topicClassificationStatus ?? undefined,
    topic_classification_confidence: row.topicClassificationConfidence ?? undefined,
    topic_classification_error: row.topicClassificationError ?? undefined,
    tags: row.tags ?? [],
    thread_id: row.threadId ?? undefined,
    ingest_error: row.ingestError ?? undefined,
    snapshot_completeness: row.snapshotCompleteness ?? undefined,
    created_at: row.createdAt ?? undefined,
    updated_at: row.updatedAt ?? undefined,
    // Compare UTC dates so the badge is independent of the server's timezone.
    is_new_today: new Date(row.createdAt).toISOString().slice(0, 10) ===
      new Date().toISOString().slice(0, 10),
    pinned_topic_id: row.pinnedTopicId ?? undefined,
    user_id: row.userId ?? undefined,
  };
}
