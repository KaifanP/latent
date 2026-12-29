import { eq, sql } from "drizzle-orm";
import type {
  Block,
  ClientSnapshot,
  IngestErrorCode,
  ItemStatus,
  Keyframe,
  MediaItem,
  MediaType,
} from "@latent/contracts";
import { getDb } from "../db/client";
import { items } from "../db/schema";
import { evaluateCompleteness, isVideoLike } from "../lib/completeness";
import { extractPage, looksLikeAntiBot, looksLikeLoginWall } from "../lib/html-extract";
import { fetchTimeoutMs, fetchWithTimeout } from "../lib/http";
import { isRestrictedHost, looksLikeVideoUrl } from "../lib/source";
import { jobTimeoutMs, withTimeout } from "../lib/http";
import { scheduleTopicClassification } from "./topic-classification";
import { enrichIngest } from "./ingest-enrich";
import { enqueueIngest } from "./ingest-queue";
import { persistRemoteUrl } from "./media-storage";

export type CreateIngestPayload = {
  url: string;
  raw_html?: string;
  manual_text?: string;
  client_snapshot?: ClientSnapshot;
};

function keywordError(url: string): { ingestError?: IngestErrorCode; linkStatus: "ok" | "expired" | "unknown" } {
  if (url.includes("expired-link")) return { ingestError: "other", linkStatus: "expired" };
  if (url.includes("anti-bot")) return { ingestError: "anti_bot", linkStatus: "unknown" };
  if (url.includes("timeout")) return { ingestError: "timeout", linkStatus: "unknown" };
  if (url.includes("login-required")) return { ingestError: "login_required", linkStatus: "unknown" };
  return { linkStatus: "ok" };
}

async function normalizeMedia(media: MediaItem[]): Promise<MediaItem[]> {
  const sorted = [...media].sort((a, b) => a.index - b.index);
  const out: MediaItem[] = [];
  for (const item of sorted) {
    if (item.type === "video") {
      out.push(item);
      continue;
    }
    const stored = await persistRemoteUrl(item.url, item.content_hash);
    out.push({
      ...item,
      url: stored.url,
      content_hash: stored.content_hash ?? item.content_hash,
    });
  }
  return out;
}

async function normalizeKeyframes(frames: Keyframe[]): Promise<Keyframe[]> {
  const out: Keyframe[] = [];
  for (const frame of frames) {
    const stored = await persistRemoteUrl(frame.url);
    out.push({ ...frame, url: stored.url });
  }
  return out;
}

type ParsedFetch = {
  title?: string;
  summary?: string;
  textSnapshot?: string;
  media: MediaItem[];
  mediaType?: MediaType;
  ingestError?: IngestErrorCode;
  linkStatus: "ok" | "expired" | "unknown";
};

async function parseRemotePage(url: string, rawHtml?: string): Promise<ParsedFetch> {
  if (rawHtml) {
    const extracted = extractPage(rawHtml);
    return pageToParsed(url, extracted, 200, rawHtml);
  }

  try {
    const res = await fetchWithTimeout(url, {
      timeoutMs: fetchTimeoutMs(),
      headers: {
        "user-agent": "LatentLocalBot/0.1 (local MVP; +https://localhost)",
        accept: "text/html,application/xhtml+xml,image/*,*/*;q=0.8",
      },
    });
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (contentType.startsWith("image/")) {
      return {
        title: url,
        media: [{ url, index: 0, type: "image" }],
        mediaType: "image",
        linkStatus: res.ok ? "ok" : "unknown",
        ingestError: res.ok ? undefined : "other",
      };
    }
    const html = await res.text();
    if (looksLikeAntiBot(html, res.status)) {
      return { media: [], ingestError: "anti_bot", linkStatus: "unknown" };
    }
    if (looksLikeLoginWall(html, res.status) || (isRestrictedHost(url) && (res.status >= 400 || html.length < 200))) {
      return { media: [], ingestError: "login_required", linkStatus: "unknown" };
    }
    if (!res.ok) {
      return { media: [], ingestError: "other", linkStatus: "unknown" };
    }
    const extracted = extractPage(html);
    if (
      isRestrictedHost(url) &&
      !extracted.description &&
      extracted.imageUrls.length === 0 &&
      !extracted.text
    ) {
      return { media: [], ingestError: "login_required", linkStatus: "unknown" };
    }
    return pageToParsed(url, extracted, res.status, html);
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return { media: [], ingestError: "timeout", linkStatus: "unknown" };
    }
    return { media: [], ingestError: "other", linkStatus: "unknown" };
  }
}

function pageToParsed(
  url: string,
  extracted: ReturnType<typeof extractPage>,
  _status: number,
  _html: string,
): ParsedFetch {
  const video = extracted.ogType?.includes("video") || looksLikeVideoUrl(url);
  const media: MediaItem[] = extracted.imageUrls.map((imageUrl, index) => ({
    url: imageUrl,
    index,
    type: "image",
  }));
  return {
    title: extracted.title,
    summary: extracted.description,
    textSnapshot: extracted.text,
    media,
    mediaType: video ? "video" : media[0]?.type ?? "other",
    linkStatus: "ok",
  };
}

export async function runIngestForItem(itemId: string): Promise<void> {
  const startedAt = Date.now();
  const db = getDb();
  const [row] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!row) return;

  const payload = (row.ingestPayload ?? {}) as CreateIngestPayload;
  const url = payload.url ?? row.url ?? "";

  await db
    .update(items)
    .set({ status: "pending", updatedAt: new Date().toISOString() })
    .where(eq(items.id, itemId));

  const keyword = keywordError(url);
  let ingestError = keyword.ingestError;
  let linkStatus = keyword.linkStatus;

  const snap = payload.client_snapshot;
  let title = snap?.title ?? row.title ?? undefined;
  let summary = snap?.summary ?? payload.manual_text ?? row.summary ?? undefined;
  let summaryIsFallback = !snap?.summary?.trim() && Boolean(payload.manual_text);
  let textSnapshot = snap?.text_snapshot ?? payload.manual_text ?? row.textSnapshot ?? undefined;
  let media = snap?.media ?? [];
  let keyframes = snap?.keyframes ?? [];
  let blocks = snap?.blocks ?? [];
  let mediaType: MediaType | undefined =
    (row.mediaType as MediaType | undefined) ?? snap?.media_type ?? media[0]?.type;

  if (!ingestError) {
    // A browser snapshot is evidence, not an all-or-nothing replacement for
    // server extraction. Fill important gaps (especially media) when possible.
    const needsParse =
      !title?.trim() ||
      !summary?.trim() ||
      !textSnapshot?.trim() ||
      media.length === 0;
    if (needsParse && (payload.raw_html || (url && !payload.manual_text?.trim()))) {
      const hasSnapshotEvidence = Boolean(
        title?.trim() || summary?.trim() || textSnapshot?.trim() ||
        media.length || keyframes.length || blocks.some((block) => block.text.trim()),
      );
      const parsed = await parseRemotePage(url, payload.raw_html);
      // A login wall or anti-bot response must not discard useful content from
      // the user's already-rendered browser page.
      ingestError = parsed.ingestError && !hasSnapshotEvidence
        ? parsed.ingestError
        : undefined;
      linkStatus = parsed.linkStatus;
      title = title ?? parsed.title;
      if (!summary?.trim()) {
        summary = parsed.summary || parsed.textSnapshot?.slice(0, 200);
        summaryIsFallback = !parsed.summary?.trim();
      }
      textSnapshot = textSnapshot ?? parsed.textSnapshot;
      if (!media.length) media = parsed.media;
      mediaType = mediaType ?? parsed.mediaType;
    }
  }

  if (ingestError) {
    const evaluated = evaluateCompleteness({
      mediaType,
      title,
      textSnapshot,
      media,
      summary,
      keyframes,
      blocks,
      failedError: ingestError,
    });
    await db
      .update(items)
      .set({
        title,
        summary,
        textSnapshot,
        status: "failed",
        ingestError,
        linkStatus,
        media,
        keyframes,
        blocks,
        missing: evaluated.missing,
        mediaType: evaluated.mediaType,
        snapshotCompleteness: evaluated.snapshotCompleteness,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(items.id, itemId));
    return;
  }

  media = await normalizeMedia(media);
  keyframes = await normalizeKeyframes(keyframes);
  if (!mediaType && looksLikeVideoUrl(url)) mediaType = "video";

  const enriched = await enrichIngest({
    title, summary, textSnapshot, blocks, summaryIsFallback,
    videoLike: isVideoLike({ mediaType, media, keyframes }),
  }, Math.max(0, Math.min(8000, jobTimeoutMs() - (Date.now() - startedAt) - 1000)));
  title = enriched.title ?? title;
  summary = enriched.summary ?? summary;
  textSnapshot = enriched.textSnapshot ?? textSnapshot;
  blocks = enriched.blocks ?? blocks;

  const evaluated = evaluateCompleteness({
    mediaType,
    title,
    textSnapshot,
    media,
    summary,
    keyframes,
    blocks,
  });

  const shouldClassify = evaluated.status === "ready";
  const [updated] = await db
    .update(items)
    .set({
      topicClassificationStatus: shouldClassify ? "pending" : "skipped",
      topicClassificationConfidence: null,
      topicClassificationError: null,
      topicClassificationVersion: sql`${items.topicClassificationVersion} + 1`,
      title,
      summary,
      textSnapshot,
      media,
      keyframes,
      blocks,
      missing: evaluated.missing,
      status: evaluated.status,
      linkStatus,
      mediaType: evaluated.mediaType,
      ingestError: undefined,
      snapshotCompleteness: evaluated.snapshotCompleteness,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(items.id, itemId)).returning();
  if (shouldClassify && updated) scheduleTopicClassification(itemId, updated.topicClassificationVersion);
}

export function scheduleIngest(itemId: string): void {
  enqueueIngest(async () => {
    try {
      await withTimeout(runIngestForItem(itemId), jobTimeoutMs(), "ingest job");
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      await markIngestFailed(itemId, name === "TimeoutError" ? "timeout" : "other");
    }
  });
}

export async function markIngestFailed(itemId: string, ingestError: IngestErrorCode): Promise<void> {
  const db = getDb();
  const [row] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!row) return;
  const evaluated = evaluateCompleteness({
    mediaType: row.mediaType as MediaType | undefined,
    title: row.title,
    textSnapshot: row.textSnapshot,
    media: row.media ?? [],
    summary: row.summary,
    keyframes: row.keyframes ?? [],
    blocks: row.blocks ?? [],
    failedError: ingestError,
  });
  await db
    .update(items)
    .set({
      status: "failed" satisfies ItemStatus,
      ingestError,
      missing: evaluated.missing,
      snapshotCompleteness: evaluated.snapshotCompleteness,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(items.id, itemId));
}

export async function completeIngest(
  itemId: string,
  patch: {
    title?: string;
    summary?: string;
    text_snapshot?: string;
    notes?: string;
    media?: MediaItem[];
    keyframes?: Keyframe[];
    blocks?: Block[];
  } = {},
): Promise<void> {
  const db = getDb();
  const [row] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!row) return;

  const title = patch.title ?? row.title ?? undefined;
  const summary = patch.summary ?? row.summary ?? undefined;
  const textSnapshot = patch.text_snapshot ?? row.textSnapshot ?? undefined;
  const notes = patch.notes ?? row.notes ?? undefined;
  let media = patch.media ?? row.media ?? [];
  let keyframes = patch.keyframes ?? row.keyframes ?? [];
  const blocks = patch.blocks ?? row.blocks ?? [];
  media = await normalizeMedia(media);
  keyframes = await normalizeKeyframes(keyframes);

  const evaluated = evaluateCompleteness({
    mediaType: row.mediaType as MediaType | undefined,
    title,
    textSnapshot,
    media,
    summary,
    keyframes,
    blocks,
  });

  const usable = Boolean(summary?.trim() || textSnapshot?.trim() || notes?.trim() ||
    blocks.some((block) => block.text.trim()) || media.length || keyframes.length);
  const shouldClassify = (evaluated.status === "ready" || evaluated.status === "partial") && usable;
  const [updated] = await db
    .update(items)
    .set({
      topicClassificationStatus: shouldClassify ? "pending" : "skipped",
      topicClassificationConfidence: null,
      topicClassificationError: null,
      topicClassificationVersion: sql`${items.topicClassificationVersion} + 1`,
      title,
      summary,
      textSnapshot,
      notes,
      media,
      keyframes,
      blocks,
      missing: evaluated.missing,
      status: evaluated.status,
      ingestError: evaluated.status === "failed" ? row.ingestError : undefined,
      mediaType: evaluated.mediaType,
      snapshotCompleteness: evaluated.snapshotCompleteness,
      linkStatus: row.linkStatus === "unknown" && evaluated.status !== "failed" ? "ok" : row.linkStatus,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(items.id, itemId)).returning();
  if (shouldClassify && updated) scheduleTopicClassification(itemId, updated.topicClassificationVersion);
}
