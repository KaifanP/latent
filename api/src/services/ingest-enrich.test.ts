import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { closeDb, initDb } from "../db/client";
import { runMigrations } from "../db/migrate";
import { items } from "../db/schema";
import { geminiResponse, mockGemini } from "../test/gemini";
import { enrichIngest } from "./ingest-enrich";
import { runIngestForItem } from "./ingest";
import { waitForTopicClassification } from "./topic-classification";

const source = "00:12 The presenter explains how sunlight supplies energy to plants.";
const generated = {
  title: "Plant energy", summary: "Plants use sunlight.", text_snapshot: source,
  blocks: [{ text: "The presenter explains how sunlight supplies energy to plants.", timestamp_ms: 12000, timestamp_evidence: source }],
  media: [{ url: "https://invented.invalid/video.mp4" }], keyframes: [{ url: "/fake.jpg" }],
};

test("enrichment accepts evidenced timestamps, drops invented timestamps/assets, and preserves existing fields", async () => {
  const restore = mockGemini(() => geminiResponse({ ...generated, blocks: [
    ...generated.blocks,
    { text: "Unsupported time", timestamp_ms: 90000, timestamp_evidence: source },
  ] }));
  try {
    const result = await enrichIngest({ title: "Original", textSnapshot: source, blocks: [], videoLike: true });
    expect(result.title).toBeUndefined();
    expect(result.summary).toBe(generated.summary);
    expect(result.blocks).toEqual([
      { block_id: "ingest-1", text: generated.blocks[0]!.text, timestamp_ms: 12000 },
      { block_id: "ingest-2", text: "Unsupported time" },
    ]);
    expect(result).not.toHaveProperty("media");
    expect(result).not.toHaveProperty("keyframes");
  } finally { restore(); }
});

test("enrichment skips empty/complete inputs and bounds a stalled provider", async () => {
  let calls = 0;
  const restore = mockGemini(() => { calls++; return new Promise(() => {}); });
  try {
    expect(await enrichIngest({ textSnapshot: " ", blocks: [], videoLike: true })).toEqual({});
    expect(await enrichIngest({ title: "Title", summary: "Summary", textSnapshot: source, blocks: [], videoLike: false })).toEqual({});
    expect(calls).toBe(0);
    expect(await enrichIngest({ textSnapshot: source, blocks: [], videoLike: true }, 5)).toEqual({});
    expect(calls).toBe(1);
  } finally { restore(); }
});

test("ingest enriches raw HTML, manual text and remote extraction; failures retain extracted completeness", async () => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "pglite:memory";
  let mode = "success";
  let calls = 0;
  const restore = mockGemini(() => {
    calls++;
    if (mode === "upstream") return new Response("sensitive provider details", { status: 503 });
    if (mode === "invalid") return geminiResponse({ blocks: "invalid" });
    return geminiResponse(generated);
  });
  const geminiFetch = globalThis.fetch;
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    if (String(url) === "https://example.test/video") return new Response(`<title>Extracted</title><p>${source}</p>`);
    return geminiFetch(url as string, init);
  }) as typeof fetch;
  try {
    const db = await initDb();
    await runMigrations();
    for (const kind of ["html", "manual", "remote", "missing-key", "upstream", "invalid", "failed", "empty"]) {
      mode = kind;
      if (kind === "missing-key") delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = "test-only-placeholder";
      const before = calls;
      await db.insert(items).values({
        id: kind, userId: "default-user", mediaType: "video",
        ingestPayload: {
          url: kind === "failed" ? "https://example.test/anti-bot" : "https://example.test/video",
          ...(kind === "manual" ? { manual_text: source } : kind === "remote" ? {} : {
            raw_html: kind === "empty" ? "<html></html>" : `<title>Extracted</title><p>${source}</p>`,
          }),
        },
      });
      await runIngestForItem(kind);
      const [row] = await db.select().from(items).where(eq(items.id, kind));
      expect(row!.media).toEqual([]);
      expect(row!.keyframes).toEqual([]);
      if (["html", "manual", "remote"].includes(kind)) {
        expect(row!.summary).toBe(generated.summary);
        expect(row!.blocks[0]!.timestamp_ms).toBe(12000);
        expect(row!.missing).toEqual(["media_sequence"]);
        expect(row!.snapshotCompleteness).toBeCloseTo(2 / 3);
        expect(row!.status).toBe("partial");
      } else {
        expect(row!.blocks).toEqual([]);
        expect(row!.status).toBe(kind === "failed" ? "failed" : "partial");
        expect(row!.missing).toContain("transcript_blocks");
        if (["missing-key", "upstream", "invalid"].includes(kind)) {
          expect(row!.summary).toBe(source);
          expect(row!.textSnapshot).toBe(source);
          expect(row!.snapshotCompleteness).toBe(0);
        }
      }
      if (["missing-key", "failed", "empty"].includes(kind)) expect(calls).toBe(before);
    }
  } finally {
    await closeDb();
    restore();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});

test("rendered browser evidence survives a blocked server fallback", async () => {
  const previousUrl = process.env.DATABASE_URL;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  let fetchCalls = 0;
  process.env.DATABASE_URL = "pglite:memory";
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = (async () => {
    fetchCalls++;
    return new Response("access denied", { status: 429 });
  }) as unknown as typeof fetch;
  try {
    const db = await initDb();
    await runMigrations();
    await db.insert(items).values({
      id: "browser-snapshot",
      userId: "default-user",
      ingestPayload: {
        url: "https://www.xiaohongshu.com/explore/post-1",
        client_snapshot: {
          title: "Rendered post title",
          summary: "Rendered post summary",
          media: [{
            url: "https://img.example.test/post.webp",
            index: 0,
            type: "image",
          }],
        },
      },
    });

    await runIngestForItem("browser-snapshot");
    const [row] = await db.select().from(items).where(eq(items.id, "browser-snapshot"));
    expect(row!.status).toBe("ready");
    expect(row!.ingestError).toBeNull();
    expect(row!.title).toBe("Rendered post title");
    expect(row!.media).toHaveLength(1);
    expect(fetchCalls).toBeGreaterThan(0);
  } finally {
    await waitForTopicClassification();
    await closeDb();
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});
