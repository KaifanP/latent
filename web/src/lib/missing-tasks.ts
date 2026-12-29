import type { Item, MediaType, MissingKind } from "@latent/contracts";

type MissingItem = Pick<Item, "missing" | "title" | "media_type" | "status">;

export function missingTaskLabel(
  kind: MissingKind,
  item: { title?: string; media_type?: MediaType },
): string {
  switch (kind) {
    case "media_sequence":
      return item.media_type === "image" ? "图片" : "媒体";
    case "body":
      return "正文";
    case "summary":
      return item.title?.trim() ? "摘要" : "标题";
    case "keyframes":
      return "关键画面";
    case "transcript_blocks":
      return "可跳转文字";
    default:
      return kind;
  }
}

/** User-facing result after a save, or the reason a row is still partial. */
export function missingSummary(item: MissingItem): string {
  if (item.status === "ready" || item.missing.length === 0) return "已补全";
  if (
    item.media_type === "image" &&
    item.missing.length === 1 &&
    item.missing[0] === "media_sequence"
  ) {
    return "还缺图片";
  }
  return `仍缺少${item.missing.map((kind) => missingTaskLabel(kind, item)).join("、")}`;
}

export function completeFields(item: Pick<Item, "missing" | "status" | "title">): {
  title: boolean;
  summary: boolean;
  body: boolean;
  media: boolean;
} {
  if (item.status === "failed" && item.missing.length === 0) {
    return { title: true, summary: true, body: true, media: true };
  }
  const missing = new Set(item.missing);
  const untitled = !item.title?.trim();
  return {
    title: untitled,
    summary: missing.has("summary") && !untitled,
    body: missing.has("body") || missing.has("transcript_blocks"),
    media: missing.has("media_sequence"),
  };
}
