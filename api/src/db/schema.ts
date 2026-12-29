import {
  jsonb,
  pgTable,
  text,
  timestamp,
  integer,
  doublePrecision,
} from "drizzle-orm/pg-core";
import type {
  ApiWarning,
  Block,
  ChatMessage,
  ChatRole,
  Citation,
  IngestErrorCode,
  ItemStatus,
  Keyframe,
  LinkStatus,
  MediaItem,
  MergeDraft,
  MissingKind,
  TopicClassificationStatus,
  TopicClassificationError,
} from "@latent/contracts";

export const topics = pgTable("topics", {
  id: text("id").primaryKey(),
  parentId: text("parent_id"),
  name: text("name").notNull(),
  sort: integer("sort").notNull(),
});

export const items = pgTable("items", {
  id: text("id").primaryKey(),
  url: text("url"),
  title: text("title"),
  summary: text("summary"),
  textSnapshot: text("text_snapshot"),
  notes: text("notes"),
  mediaType: text("media_type"),
  media: jsonb("media").$type<MediaItem[]>().notNull().default([]),
  keyframes: jsonb("keyframes").$type<Keyframe[]>().notNull().default([]),
  blocks: jsonb("blocks").$type<Block[]>().notNull().default([]),
  missing: jsonb("missing").$type<MissingKind[]>().notNull().default([]),
  status: text("status").$type<ItemStatus>().notNull().default("pending"),
  linkStatus: text("link_status").$type<LinkStatus>().notNull().default("unknown"),
  topicClassificationStatus: text("topic_classification_status").$type<TopicClassificationStatus>(),
  topicClassificationConfidence: doublePrecision("topic_classification_confidence"),
  topicClassificationError: text("topic_classification_error").$type<TopicClassificationError>(),
  // Internal generation counter: stale AI jobs cannot overwrite newer/manual assignments.
  topicClassificationVersion: integer("topic_classification_version").notNull().default(0),
  topicIds: jsonb("topic_ids").$type<string[]>().notNull().default([]),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  threadId: text("thread_id"),
  pinnedTopicId: text("pinned_topic_id"),
  ingestError: text("ingest_error").$type<IngestErrorCode>(),
  snapshotCompleteness: doublePrecision("snapshot_completeness"),
  userId: text("user_id"),
  ingestPayload: jsonb("ingest_payload").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

export const threads = pgTable("threads", {
  id: text("id").primaryKey(),
  itemId: text("item_id"),
  mergeSessionId: text("merge_session_id"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  userId: text("user_id"),
  role: text("role").$type<ChatRole>().notNull(),
  content: text("content").notNull(),
  citations: jsonb("citations").$type<Citation[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

export const mergeSessions = pgTable("merge_sessions", {
  id: text("id").primaryKey(),
  itemIds: jsonb("item_ids").$type<string[]>().notNull(),
  threadId: text("thread_id"),
  userId: text("user_id"),
  draft: jsonb("draft").$type<MergeDraft>(),
  warnings: jsonb("warnings").$type<ApiWarning[]>(),
  messages: jsonb("messages").$type<ChatMessage[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});
