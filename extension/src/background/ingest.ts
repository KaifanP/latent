import type { IngestResult } from "@/types/candidate";
import {
  itemsEndpoint,
  type ExtensionSettings,
} from "@/shared/settings";
import type { ClientSnapshot, IngestRequestItem } from "@/shared/protocol";

const MAX_TEXT_SNAPSHOT_CHARS = 100_000;
const MAX_BLOCK_CHARS = 4_000;
const MAX_BLOCKS = 80;

function blocksFromText(itemId: string, text: string): NonNullable<ClientSnapshot["blocks"]> {
  const paragraphs = text
    .split(/\n+/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const blocks: NonNullable<ClientSnapshot["blocks"]> = [];
  let pending = "";
  const flush = () => {
    if (!pending || blocks.length >= MAX_BLOCKS) return;
    blocks.push({ block_id: `${itemId}-dom-${blocks.length + 1}`, text: pending });
    pending = "";
  };
  for (const paragraph of paragraphs) {
    let remaining = paragraph;
    while (remaining && blocks.length < MAX_BLOCKS) {
      const available = MAX_BLOCK_CHARS - pending.length - (pending ? 1 : 0);
      if (available <= 0) {
        flush();
        continue;
      }
      const piece = remaining.slice(0, available);
      pending = pending ? `${pending}\n${piece}` : piece;
      remaining = remaining.slice(piece.length);
      if (remaining || pending.length >= MAX_BLOCK_CHARS) flush();
    }
    if (blocks.length >= MAX_BLOCKS) break;
  }
  flush();
  return blocks;
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, "ok" | "status" | "text" | "json">>;

function snapshotFromItem(item: IngestRequestItem): ClientSnapshot | undefined {
  const snapshot: ClientSnapshot = {};
  if (item.title) snapshot.title = item.title;
  if (item.snippet) {
    snapshot.summary = item.snippet;
  }
  if (item.mediaType === "image") snapshot.media_type = "image";
  else if (item.mediaType === "video") snapshot.media_type = "video";
  else if (item.mediaType === "article" || item.mediaType === "note") snapshot.media_type = "other";
  const capturedText = (item.textSnapshot || item.snippet || "")
    .trim()
    .slice(0, MAX_TEXT_SNAPSHOT_CHARS);
  if (capturedText) {
    snapshot.text_snapshot = capturedText;
    if (item.textSnapshot) snapshot.blocks = blocksFromText(item.id, capturedText);
  }
  if (item.snapshotMedia?.length) {
    snapshot.media = item.snapshotMedia;
  } else if (item.thumbnail) {
    snapshot.media = [{
      url: item.thumbnail,
      index: 0,
      // The URL is commonly a poster, but the type must preserve video
      // completeness rules for video candidates.
      type: item.mediaType === "video" ? "video" : "image",
    }];
  }
  if (!snapshot.title && !snapshot.summary && !snapshot.text_snapshot && !snapshot.media && !snapshot.blocks) {
    return undefined;
  }
  return snapshot;
}

async function readErrorMessage(res: Pick<Response, "status" | "text" | "json">): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return `入库失败（HTTP ${res.status}）`;
    try {
      const parsed = JSON.parse(raw) as { message?: string; code?: string };
      if (parsed.message) return parsed.message;
      if (parsed.code) return parsed.code;
    } catch {
      // not JSON
    }
    return raw.slice(0, 180);
  } catch {
    return `入库失败（HTTP ${res.status}）`;
  }
}

export async function postCreateItem(args: {
  apiBaseUrl: string;
  inviteCode?: string;
  url: string;
  snapshot?: ClientSnapshot;
  fetchImpl?: FetchLike;
}): Promise<{ ok: boolean; status: number; error?: string; itemId?: string; duplicate?: boolean }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const invite = args.inviteCode?.trim();
  if (invite) {
    headers["X-Invite-Code"] = invite;
  }

  const body: { url: string; client_snapshot?: ClientSnapshot } = { url: args.url };
  if (args.snapshot) body.client_snapshot = args.snapshot;

  try {
    const res = await fetchImpl(itemsEndpoint(args.apiBaseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: await readErrorMessage(res) };
    }
    let itemId: string | undefined;
    let duplicate = false;
    try {
      const parsed = JSON.parse(await res.text()) as {
        item?: { id?: string };
        duplicate?: boolean;
      };
      itemId = parsed.item?.id;
      duplicate = parsed.duplicate === true;
    } catch {
      itemId = undefined;
    }
    return { ok: true, status: res.status, itemId, duplicate };
  } catch (err) {
    const message = err instanceof Error ? err.message : "网络异常";
    return { ok: false, status: 0, error: message };
  }
}

export async function ingestItems(args: {
  items: IngestRequestItem[];
  settings: ExtensionSettings;
  fetchImpl?: FetchLike;
}): Promise<IngestResult> {
  const { items, settings, fetchImpl } = args;
  if (items.length === 0) {
    return {
      success: false,
      ingestedIds: [],
      message: "未选择任何条目",
    };
  }
  if (!settings.apiBaseUrl) {
    return {
      success: false,
      ingestedIds: [],
      message: "请先在扩展弹窗中配置 API 地址",
      error: "MISSING_API_BASE",
    };
  }

  const ingestedIds: string[] = [];
  const failures: string[] = [];
  const results: IngestResult["results"] = [];

  for (const item of items) {
    const result = await postCreateItem({
      apiBaseUrl: settings.apiBaseUrl,
      inviteCode: settings.inviteCode,
      url: item.url,
      snapshot: snapshotFromItem(item),
      fetchImpl,
    });
    if (result.ok) {
      ingestedIds.push(item.id);
      results.push({
        candidateId: item.id,
        itemId: result.itemId,
        outcome: result.duplicate ? "duplicate" : "created",
        message: result.duplicate ? "已在书架中" : "已收入",
      });
    } else {
      failures.push(result.error || "入库失败");
      results.push({
        candidateId: item.id,
        outcome: "failed",
        message: result.error || "入库失败",
      });
      if (result.status === 401) {
        return {
          success: false,
          ingestedIds,
          results,
          message: result.error || "邀请码无效或缺失",
          error: "INVITE_REQUIRED",
        };
      }
    }
  }

  const created = results.filter((entry) => entry.outcome === "created").length;
  const duplicates = results.filter((entry) => entry.outcome === "duplicate").length;
  if (ingestedIds.length === items.length) {
    const message = duplicates > 0 && created === 0
      ? "已在书架中"
      : duplicates > 0
        ? `已入库 ${created} 项，${duplicates} 条已在书架中`
        : `已成功入库 ${created} 项灵感`;
    return { success: true, ingestedIds, results, message };
  }
  if (ingestedIds.length > 0) {
    return {
      success: true,
      ingestedIds,
      results,
      message: `已入库 ${created} 项，${failures.length} 项失败`,
    };
  }
  return {
    success: false,
    ingestedIds: [],
    results,
    message: failures[0] || "入库失败，请重试",
    error: "INGEST_FAILED",
  };
}
