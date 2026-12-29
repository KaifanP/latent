import type { CandidateMediaType } from "@/types/candidate";

export type PlatformHint = "xiaohongshu" | "douyin" | "bilibili" | "generic";

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function detectPlatform(url: string): PlatformHint {
  const host = hostnameOf(url);
  if (host.includes("xiaohongshu") || host.includes("xhslink")) return "xiaohongshu";
  if (
    host.includes("douyin") ||
    host.includes("iesdouyin") ||
    host.includes("tiktok")
  ) {
    return "douyin";
  }
  if (host.includes("bilibili") || host === "b23.tv") return "bilibili";
  return "generic";
}

export function inferSourceLabel(url: string): string {
  const host = hostnameOf(url);
  if (!host) return "网页";
  if (host.includes("xiaohongshu") || host.includes("xhslink")) return "小红书";
  if (host.includes("douyin") || host.includes("iesdouyin") || host.includes("tiktok")) {
    return "抖音";
  }
  if (host.includes("bilibili") || host === "b23.tv") return "Bilibili";
  if (host.includes("sspai")) return "少数派";
  if (host.includes("zhihu")) return "知乎";
  if (host === "news.ycombinator.com") return "Hacker News";
  if (host === "lobste.rs") return "Lobsters";
  if (host.includes("reddit") || host === "redd.it") return "Reddit";
  if (host === "v2ex.com") return "V2EX";
  if (host.includes("mastodon")) return "Mastodon";
  if (host === "bsky.app") return "Bluesky";
  if (host === "github.com") return "GitHub";
  if (host.includes("discourse")) return "Discourse";
  if (host.includes("weixin.qq") || host.includes("mp.weixin")) return "微信";
  if (host === "x.com" || host.includes("twitter")) return "X";
  if (host.includes("youtube") || host === "youtu.be") return "YouTube";
  return host;
}

export function inferMediaType(
  url: string,
  platform: PlatformHint,
  ogType?: string,
): CandidateMediaType {
  const lower = url.toLowerCase();
  const og = (ogType ?? "").toLowerCase();
  if (
    platform === "douyin" ||
    og.includes("video") ||
    /\/video\b|\/watch\b|\/reel\b|\/vlog\b/.test(lower)
  ) {
    return "video";
  }
  if (platform === "xiaohongshu" || /\/explore\//.test(lower) || /\/discovery\/item\//.test(lower)) {
    return "note";
  }
  if (og.includes("image") || /\.(?:jpg|jpeg|png|webp|gif)(?:$|\?)/i.test(lower)) {
    return "image";
  }
  return "article";
}

export function isLikelyContentUrl(url: string, pageUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, pageUrl);
  } catch {
    return false;
  }
  const protocol = parsed.protocol;
  if (protocol !== "http:" && protocol !== "https:") return false;
  const path = parsed.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/index.html") return false;
  if (
    /\/(?:login|signin|signup|register|search|tag|tags|category|categories|hashtag|explore)\/?$/i.test(
      path,
    )
  ) {
    return false;
  }
  return true;
}
