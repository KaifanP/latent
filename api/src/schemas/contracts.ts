import { z } from "zod";

export const mediaTypeSchema = z.enum(["image", "video", "audio", "other"]);
export const itemStatusSchema = z.enum(["pending", "ready", "partial", "failed"]);
export const linkStatusSchema = z.enum(["ok", "expired", "unknown"]);
export const missingKindSchema = z.enum([
  "media_sequence",
  "summary",
  "keyframes",
  "transcript_blocks",
  "body",
]);

export const mediaItemSchema = z.object({
  url: z.string(),
  index: z.number().int().min(0),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  type: mediaTypeSchema,
  content_hash: z.string().optional(),
});

export const keyframeSchema = z.object({
  url: z.string(),
  timestamp_ms: z.number().int().min(0),
});

export const blockSchema = z.object({
  block_id: z.string(),
  text: z.string(),
  timestamp_ms: z.number().int().min(0).optional(),
});

export const clientSnapshotSchema = z.object({
  title: z.string().optional(),
  summary: z.string().optional(),
  text_snapshot: z.string().optional(),
  media_type: mediaTypeSchema.optional(),
  media: z.array(mediaItemSchema).optional(),
  keyframes: z.array(keyframeSchema).optional(),
  blocks: z.array(blockSchema).optional(),
});

export const createItemRequestSchema = z.object({
  url: z.string().min(1),
  raw_html: z.string().optional(),
  manual_text: z.string().optional(),
  client_snapshot: clientSnapshotSchema.optional(),
});

export const listItemsQuerySchema = z.object({
  status: itemStatusSchema.optional(),
  topic_id: z.string().optional(),
  new_today: z.preprocess((value) => {
    if (value === "true" || value === "1") return true;
    if (value === "false" || value === "0") return false;
    return value;
  }, z.boolean().optional()),
});

export const pinItemRequestSchema = z.object({
  topic_id: z.string().min(1),
});

export const unpinItemRequestSchema = z.object({
  topic_id: z.string().optional(),
});

export const chatRequestSchema = z.object({
  message: z.string().min(1),
});

export const completeItemRequestSchema = z.object({
  title: z.string().optional(),
  summary: z.string().optional(),
  text_snapshot: z.string().optional(),
  notes: z.string().optional(),
  media: z.array(mediaItemSchema).optional(),
  keyframes: z.array(keyframeSchema).optional(),
  blocks: z.array(blockSchema).optional(),
});

export const reviseMergeSessionRequestSchema = z.object({
  message: z.string().min(1),
});

export const createMergeSessionRequestSchema = z.object({
  item_ids: z.array(z.string()).min(2),
});

export const patchItemRequestSchema = z.object({
  topic_ids: z.array(z.string()).optional(),
});
