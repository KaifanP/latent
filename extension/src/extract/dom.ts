export type Rect = { top: number; left: number; width: number; height: number };

export type ExtractOptions = {
  pageUrl?: string;
  parseHtml?: (html: string) => Document;
  getRect?: (el: Element) => Rect;
  viewport?: { width: number; height: number };
  limit?: number;
  /** Runtime rollback switch for the rendered-page physical reader. */
  usePhysicalReader?: boolean;
};

const JUNK_TITLES = new Set([
  "首页",
  "主页",
  "登录",
  "注册",
  "home",
  "login",
  "sign in",
  "sign up",
  "menu",
  "更多",
  "分享",
  "关注",
  "推荐",
]);

export function resolveDocument(
  source: Document | string,
  options: ExtractOptions,
): Document | null {
  if (typeof source !== "string") return source;
  if (options.parseHtml) return options.parseHtml(source);
  if (typeof DOMParser !== "undefined") {
    return new DOMParser().parseFromString(source, "text/html");
  }
  return null;
}

export function resolvePageUrl(doc: Document, fallback?: string): string {
  if (fallback) return fallback;
  const canonical = doc.querySelector("link[rel='canonical']")?.getAttribute("href");
  if (canonical) {
    try {
      return new URL(canonical, doc.location?.href || undefined).href;
    } catch {
      return canonical;
    }
  }
  if (doc.location?.href) return doc.location.href;
  try {
    if (typeof location !== "undefined" && location.href) return location.href;
  } catch {
    // ignore
  }
  return "";
}

export function cleanText(value: string | null | undefined, max = 280): string {
  if (!value) return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function isJunkTitle(title: string): boolean {
  return JUNK_TITLES.has(title.trim().toLowerCase());
}

export function metaContent(doc: Document, key: string): string | undefined {
  const el =
    doc.querySelector(`meta[property="${key}"]`) ||
    doc.querySelector(`meta[name="${key}"]`);
  const content = el?.getAttribute("content");
  return content ? cleanText(content, 500) || undefined : undefined;
}

export function absolutize(href: string | null | undefined, base: string): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("javascript:") || trimmed.startsWith("data:")) {
    return undefined;
  }
  try {
    const url = new URL(trimmed, base || undefined);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    url.hash = "";
    return url.href;
  } catch {
    return undefined;
  }
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }
    return parsed.href;
  } catch {
    return url.replace(/#.*$/, "").replace(/\/+$/, "");
  }
}

export function hashId(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `cand_${(h >>> 0).toString(36)}`;
}

export function isExtensionHost(el: Element): boolean {
  return Boolean(el.closest("#latent-extension-host"));
}

export function isInMain(el: Element): boolean {
  return Boolean(el.closest("main, article, [role='main']"));
}

export function isInNav(el: Element): boolean {
  return Boolean(
    el.closest("nav, header, footer, [role='navigation'], [role='banner'], [role='contentinfo']"),
  );
}

export function isInViewport(
  el: Element,
  options: ExtractOptions,
): boolean {
  const getRect = options.getRect;
  if (!getRect && typeof el.getBoundingClientRect !== "function") return false;
  const rect = getRect ? getRect(el) : el.getBoundingClientRect();
  if (!rect) return false;
  const width = rect.width ?? 0;
  const height = rect.height ?? 0;
  const top = rect.top ?? 0;
  const left = rect.left ?? 0;
  // Linkedom / no-layout documents report empty rects — treat as unknown, not off-screen.
  if (width === 0 && height === 0 && top === 0 && left === 0) return false;
  const vh = options.viewport?.height ?? (typeof window !== "undefined" ? window.innerHeight : 0);
  const vw = options.viewport?.width ?? (typeof window !== "undefined" ? window.innerWidth : 0);
  if (!vh && !vw) return false;
  const bottom = top + height;
  const right = left + width;
  return bottom > 0 && top < (vh || Number.POSITIVE_INFINITY) && right > 0 && left < (vw || Number.POSITIVE_INFINITY);
}

export function firstImgSrc(root: Element, pageUrl: string): string | undefined {
  const img = root.querySelector("img");
  if (!img) return undefined;
  const currentSrc = (img as HTMLImageElement).currentSrc;
  const pictureSrcset = img.parentElement?.matches("picture")
    ? img.parentElement.querySelector("source")?.getAttribute("srcset")
    : null;
  const src =
    currentSrc ||
    img.getAttribute("data-original") ||
    img.getAttribute("data-src") ||
    pickSrcFromSrcset(img.getAttribute("srcset")) ||
    pickSrcFromSrcset(pictureSrcset ?? null) ||
    img.getAttribute("src");
  return absolutize(src, pageUrl);
}

function pickSrcFromSrcset(srcset: string | null): string | undefined {
  if (!srcset) return undefined;
  const candidates = srcset.split(",").map((part) => {
    const [url, descriptor = ""] = part.trim().split(/\s+/);
    const score = descriptor.endsWith("w") || descriptor.endsWith("x")
      ? Number.parseFloat(descriptor)
      : 0;
    return { url, score: Number.isFinite(score) ? score : 0 };
  }).filter((candidate) => candidate.url);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url;
}

function isDocumentNode(node: Element | Document): node is Document {
  return (node as Document).nodeType === 9;
}

export function visibleTextSnippet(root: Element | Document, max = 280): string {
  const scope: Element | null = isDocumentNode(root)
    ? root.querySelector("article, main, [role='main']") || root.body
    : root;
  if (!scope) return "";
  const parts: string[] = [];
  const nodes = scope.querySelectorAll("h1, h2, h3, p, li, [class*='desc'], [class*='title']");
  for (const node of nodes) {
    if (isInNav(node) || isExtensionHost(node)) continue;
    const text = cleanText(node.textContent, 400);
    if (text.length >= 12) parts.push(text);
    if (parts.join(" ").length >= max) break;
  }
  if (parts.length === 0) {
    return cleanText(scope.textContent, max);
  }
  return cleanText(parts.join(" "), max);
}
