export type SourceLabel = "小红书" | "抖音" | "X" | "Bilibili" | "网页" | "未知来源";

export function hostnameOf(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return undefined;
  }
}

export function inferSourceLabel(url?: string | null): SourceLabel {
  const host = hostnameOf(url);
  if (!host) return "未知来源";
  if (host.includes("xiaohongshu") || host.includes("xhslink")) return "小红书";
  if (host.includes("douyin") || host.includes("iesdouyin") || host.includes("tiktok")) {
    return "抖音";
  }
  if (host === "x.com" || host.endsWith(".x.com") || host.includes("twitter")) return "X";
  if (host.includes("bilibili") || host === "b23.tv") return "Bilibili";
  return "网页";
}

export function isRestrictedHost(url?: string | null): boolean {
  const label = inferSourceLabel(url);
  return label === "小红书" || label === "抖音" || label === "X";
}

export function looksLikeVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  const host = hostnameOf(url) ?? "";
  return (
    /(?:^|[/.])(?:vlog|video|watch|reel)/.test(lower) ||
    host.includes("bilibili") ||
    host.includes("youtube") ||
    host.includes("youtu.be") ||
    host.includes("douyin") ||
    host.includes("tiktok") ||
    host.includes("vimeo")
  );
}
