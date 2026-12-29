import type { Block, Keyframe, MediaItem } from "@latent/contracts";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { closeDb, getDb, initDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { items, topics } from "../src/db/schema";

const USER_ID = "default-user";

const carouselMedia: MediaItem[] = [
  {
    url: "/media/seed-carousel-0.jpg",
    index: 0,
    type: "image",
    width: 1080,
    height: 1350,
    content_hash: "seed_carousel_0",
  },
  {
    url: "/media/seed-carousel-1.jpg",
    index: 1,
    type: "image",
    width: 1080,
    height: 1350,
    content_hash: "seed_carousel_1",
  },
  {
    url: "/media/seed-carousel-2.jpg",
    index: 2,
    type: "image",
    width: 1080,
    height: 1350,
    content_hash: "seed_carousel_2",
  },
];

const vlogKeyframes: Keyframe[] = [
  {
    url: "/media/seed-vlog-kf-12s.jpg",
    timestamp_ms: 12_000,
  },
];

const vlogBlocks: Block[] = [
  {
    block_id: "seed_vlog_block_intro",
    text: "Today we walk through the old town market at sunrise.",
    timestamp_ms: 0,
  },
  {
    block_id: "seed_vlog_block_tip",
    text: "Best coffee stall is the third booth on the left.",
    timestamp_ms: 45_000,
  },
];

// A valid 1x1 JPEG placeholder; generated at seed time, with no binary checked in.
const placeholderJpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALKAQb//2Q==",
  "base64",
);
const mediaDir = process.env.MEDIA_LOCAL_DIR ?? "./data/media";
await mkdir(mediaDir, { recursive: true });
for (const filename of [
  "seed-carousel-0.jpg",
  "seed-carousel-1.jpg",
  "seed-carousel-2.jpg",
  "seed-vlog-thumb.jpg",
  "seed-vlog-kf-12s.jpg",
]) {
  await writeFile(path.join(mediaDir, filename), placeholderJpeg);
}

await initDb();
await runMigrations();

const db = getDb();

await db.delete(items);
await db.delete(topics);

await db.insert(topics).values([
  { id: "topic_travel", name: "Travel", sort: 10 },
  { id: "topic_food", name: "Food", sort: 20, parentId: "topic_travel" },
]);

const now = new Date().toISOString();

await db.insert(items).values([
  {
    id: "item_seed_partial",
    url: "https://example.com/travel/partial/demo",
    title: "联调 · 部分采集",
    summary: "Travel notes saved; image sequence is still missing.",
    mediaType: "image",
    media: [],
    keyframes: [],
    blocks: [],
    missing: ["media_sequence"],
    status: "partial",
    linkStatus: "ok",
    topicIds: ["topic_travel"],
    tags: ["seed", "partial"],
    userId: USER_ID,
    snapshotCompleteness: 0.5,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: "item_seed_failed",
    url: "https://example.com/travel/failed/demo",
    title: "联调 · 采集失败",
    mediaType: "video",
    media: [],
    keyframes: [],
    blocks: [],
    missing: ["summary", "media_sequence", "keyframes", "transcript_blocks"],
    status: "failed",
    ingestError: "anti_bot",
    linkStatus: "unknown",
    topicIds: ["topic_travel"],
    tags: ["seed", "failed"],
    userId: USER_ID,
    snapshotCompleteness: 0,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: "item_seed_carousel",
    url: "https://example.com/xhs/carousel/demo",
    title: "联调 · 多图轮播",
    summary: "Seed carousel with ordered media[] (never cover-only).",
    mediaType: "image",
    media: carouselMedia,
    keyframes: [],
    blocks: [],
    missing: [],
    status: "ready",
    linkStatus: "ok",
    topicIds: ["topic_travel"],
    tags: ["seed", "carousel"],
    userId: USER_ID,
    snapshotCompleteness: 1,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: "item_seed_vlog",
    url: "https://example.com/bilibili/vlog/demo",
    title: "联调 · 长 Vlog",
    summary:
      "Morning market vlog — summary plus jumpable transcript blocks and keyframes (no full video stored).",
    mediaType: "video",
    media: [
      {
        url: "/media/seed-vlog-thumb.jpg",
        index: 0,
        type: "video",
        content_hash: "seed_vlog_thumb",
      },
    ],
    keyframes: vlogKeyframes,
    blocks: vlogBlocks,
    missing: [],
    status: "ready",
    linkStatus: "ok",
    topicIds: ["topic_travel", "topic_food"],
    tags: ["seed", "vlog"],
    userId: USER_ID,
    snapshotCompleteness: 1,
    createdAt: now,
    updatedAt: now,
  },
]);

console.log("Seed complete: 2 topics + 4 items (carousel, vlog, partial, failed) + 5 media files");

await closeDb();
