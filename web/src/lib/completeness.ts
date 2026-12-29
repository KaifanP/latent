import type { Item } from "@latent/contracts";

export function completenessLabel(item: Item): string | null {
  if (item.status === "partial" || item.missing.length > 0) {
    return "完整度：低";
  }
  if (item.snapshot_completeness !== undefined) {
    const sc = item.snapshot_completeness;
    const label = sc > 0.8 ? "高" : sc > 0.5 ? "中" : "低";
    return `完整度：${label}`;
  }
  return item.media_type === "video" && item.summary ? "完整度：高" : null;
}
