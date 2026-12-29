import type { CandidateItem } from "@/types/candidate";
import type { RankInput } from "./rank";
import type { ExtractOptions } from "./dom";
import {
  absolutize,
  cleanText,
  firstImgSrc,
  hashId,
  isExtensionHost,
  isInMain,
  isInNav,
  isInViewport,
  isJunkTitle,
  metaContent,
  visibleTextSnippet,
} from "./dom";
import {
  detectPlatform,
  inferMediaType,
  inferSourceLabel,
  isLikelyContentUrl,
  type PlatformHint,
} from "./platforms";
import { extractPlatformPost } from "./physical-reader";

type PhysicalPost = {
  platform: string;
  kind: string;
  title: string;
  author: string;
  publishedAt: string;
  body: string;
  targetUrl: string;
  isExternalLink: boolean;
  isSelfPost: boolean;
  blockedReason: string | null;
  evidenceSource: "visible-dom" | "page-metadata";
  confidence: { body: number };
};

const blockedPageDocuments = new WeakSet<Document>();

function flags(el: Element, options: ExtractOptions, isPage = false): Omit<RankInput, "item"> {
  return {
    inViewport: isPage || isInViewport(el, options),
    inMain: isPage || isInMain(el),
    inNav: !isPage && isInNav(el),
    isPage,
  };
}

function toItem(args: {
  url: string;
  title: string;
  snippet?: string;
  thumbnail?: string;
  author?: string;
  platform: PlatformHint;
  ogType?: string;
  textSnapshot?: string;
  publishedAt?: string;
  physical?: PhysicalPost;
}): CandidateItem | null {
  const title = cleanText(args.title, 180);
  if (!title || isJunkTitle(title) || !args.url) return null;
  return {
    id: hashId(args.url),
    title,
    url: args.url,
    snippet: args.snippet ? cleanText(args.snippet, 280) : undefined,
    thumbnail: args.thumbnail,
    source: inferSourceLabel(args.url),
    mediaType: inferMediaType(args.url, args.platform, args.ogType),
    author: args.author ? cleanText(args.author, 80) : undefined,
    textSnapshot: args.textSnapshot?.trim() || undefined,
    publishedAt: args.publishedAt ? cleanText(args.publishedAt, 120) : undefined,
    platform: args.physical?.platform,
    kind: args.physical?.kind,
    targetUrl: args.physical?.targetUrl || undefined,
    extractionMethod: args.physical ? "physical-dom" : "heuristic",
    evidenceSource: args.physical?.evidenceSource,
    detectedAt: "刚刚",
  };
}

function physicalPageItem(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] | null {
  blockedPageDocuments.delete(doc);
  let physical: PhysicalPost;
  try {
    physical = extractPlatformPost(doc, pageUrl) as PhysicalPost;
  } catch {
    return null;
  }
  // A challenge/login page is not a post. Returning an empty, authoritative
  // result prevents the generic fallback from ingesting challenge UI as text.
  if (physical.blockedReason) {
    blockedPageDocuments.add(doc);
    return [];
  }

  const body = physical.body?.trim() || "";
  const isKnownPost = physical.platform !== "article" && (
    body.length > 0 || physical.isExternalLink || physical.isSelfPost
  );
  const isStrongArticle = physical.platform === "article" && body.length >= 40;
  if (!isKnownPost && !isStrongArticle) return null;

  const ogType = metaContent(doc, "og:type");
  const displayTitle = physical.title || cleanText(body, 120) || physical.author;
  const snippet = body
    ? cleanText(body, 280)
    : metaContent(doc, "og:description") || metaContent(doc, "description");
  const mediaRoot = doc.querySelector([
    '[itemprop="articleBody"]',
    "[data-post-body]",
    ".post-body",
    ".RichContent-inner",
    ".topic_content",
    ".markdown-body",
    ".cooked",
    ".status__content",
  ].join(","));
  const thumbnail =
    metaContent(doc, "og:image") ||
    metaContent(doc, "twitter:image") ||
    (!physical.isExternalLink && mediaRoot ? firstImgSrc(mediaRoot, pageUrl) : undefined);
  const item = toItem({
    url: pageUrl,
    title: displayTitle,
    snippet,
    thumbnail: thumbnail ? absolutize(thumbnail, pageUrl) : undefined,
    author: physical.author || undefined,
    platform: detectPlatform(pageUrl),
    ogType,
    textSnapshot: body || undefined,
    publishedAt: physical.publishedAt || undefined,
    physical,
  });
  if (!item) return null;
  const root = doc.querySelector("main, article, [role='main']") || doc.body || doc.documentElement;
  return [{ item, ...flags(root, options, true) }];
}

function push(out: RankInput[], item: CandidateItem | null, loc: Omit<RankInput, "item">) {
  if (!item) return;
  out.push({ item, ...loc });
}

function headingText(root: Element): string {
  const heading = root.querySelector("h1, h2, h3, [class*='title'], [class*='Title']");
  return cleanText(heading?.textContent || root.getAttribute("aria-label") || "", 180);
}

function authorText(root: Element): string | undefined {
  const el = root.querySelector(
    "[rel='author'], [class*='author'], [class*='Author'], [class*='username'], [class*='user-name'], [data-e2e='video-author-name']",
  );
  const text = cleanText(el?.textContent, 80);
  return text || undefined;
}

export function collectPageCandidate(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] {
  if (!pageUrl) return [];
  if (options.usePhysicalReader !== false) {
    const physical = physicalPageItem(doc, pageUrl, options);
    if (physical !== null) return physical;
  }
  const platform = detectPlatform(pageUrl);
  const ogType = metaContent(doc, "og:type");
  const title =
    metaContent(doc, "og:title") ||
    metaContent(doc, "twitter:title") ||
    cleanText(doc.querySelector("h1")?.textContent, 180) ||
    cleanText(doc.title, 180);
  const snippet =
    metaContent(doc, "og:description") ||
    metaContent(doc, "description") ||
    metaContent(doc, "twitter:description") ||
    visibleTextSnippet(doc, 280);
  const thumbnail =
    metaContent(doc, "og:image") ||
    metaContent(doc, "twitter:image") ||
    firstImgSrc(doc.body || doc.documentElement, pageUrl);
  const author =
    metaContent(doc, "author") ||
    metaContent(doc, "og:article:author") ||
    undefined;
  const root = doc.querySelector("main, article, [role='main']") || doc.body || doc.documentElement;
  const item = toItem({
    url: pageUrl,
    title: title || inferSourceLabel(pageUrl),
    snippet,
    thumbnail: thumbnail ? absolutize(thumbnail, pageUrl) : undefined,
    author,
    platform,
    ogType,
  });
  if (!item) return [];
  return [{ item, ...flags(root, options, true) }];
}

export function collectXiaohongshu(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] {
  const out: RankInput[] = [];
  const seen = new Set<Element>();
  const nodes = doc.querySelectorAll(
    'a[href*="/explore/"], a[href*="/discovery/item/"], a[href*="xhslink.com"], [class*="note-item"], [data-note-id]',
  );
  for (const el of nodes) {
    if (isExtensionHost(el) || seen.has(el)) continue;
    seen.add(el);
    const noteId = el.getAttribute("data-note-id");
    const href =
      el.getAttribute("href") ||
      el.querySelector("a[href]")?.getAttribute("href") ||
      (noteId ? `https://www.xiaohongshu.com/explore/${noteId}` : null);
    const url = absolutize(href, pageUrl);
    if (!url || !isLikelyContentUrl(url, pageUrl)) continue;
    if (!/xiaohongshu|xhslink|\/explore\/|\/discovery\/item\//i.test(url)) continue;
    const title =
      headingText(el) ||
      cleanText(el.querySelector("img")?.getAttribute("alt"), 180) ||
      cleanText(el.getAttribute("title") || el.getAttribute("aria-label"), 180);
    const item = toItem({
      url,
      title,
      snippet: visibleTextSnippet(el, 160) || undefined,
      thumbnail: firstImgSrc(el, pageUrl),
      author: authorText(el),
      platform: "xiaohongshu",
    });
    push(out, item, flags(el, options));
  }
  return out;
}

export function collectDouyin(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] {
  const out: RankInput[] = [];
  const nodes = doc.querySelectorAll(
    'a[href*="/video/"], a[href*="v.douyin.com"], [data-e2e="feed-item"], [data-e2e="user-post-item"], [data-e2e="search-result-card"], [data-e2e="scroll-item"], [class*="video-card"]',
  );
  for (const el of nodes) {
    if (isExtensionHost(el)) continue;
    const href =
      el.getAttribute("href") ||
      el.querySelector("a[href*='/video/'], a[href*='douyin']")?.getAttribute("href");
    const url = absolutize(href, pageUrl);
    if (!url || !isLikelyContentUrl(url, pageUrl)) continue;
    if (!/douyin|tiktok|\/video\//i.test(url)) continue;
    const desc =
      cleanText(el.querySelector("[data-e2e='video-desc'], [class*='desc']")?.textContent, 180) ||
      headingText(el) ||
      cleanText(el.getAttribute("aria-label"), 180);
    const item = toItem({
      url,
      title: desc,
      snippet: visibleTextSnippet(el, 160) || undefined,
      thumbnail: firstImgSrc(el, pageUrl),
      author: authorText(el),
      platform: "douyin",
      ogType: "video",
    });
    push(out, item, flags(el, options));
  }
  return out;
}

export function collectGeneric(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] {
  const out: RankInput[] = [];
  const cards = doc.querySelectorAll(
    "article, [role='article'], main .card, main .post, [class*='feed-item'], [class*='post-item'], [class*='article-card']",
  );
  for (const el of cards) {
    if (isExtensionHost(el) || isInNav(el)) continue;
    const link = el.matches("a[href]")
      ? el
      : el.querySelector("a[href]");
    const href = link?.getAttribute("href") || "";
    const url = absolutize(href, pageUrl) || (isInMain(el) ? pageUrl : undefined);
    if (!url || !isLikelyContentUrl(url, pageUrl)) continue;
    const title =
      headingText(el) ||
      cleanText(link?.textContent, 180) ||
      cleanText(el.querySelector("img")?.getAttribute("alt"), 180);
    const item = toItem({
      url,
      title,
      snippet: visibleTextSnippet(el, 200) || undefined,
      thumbnail: firstImgSrc(el, pageUrl),
      author: authorText(el),
      platform: detectPlatform(url),
    });
    push(out, item, flags(el, options));
  }
  return out;
}

export function collectAll(
  doc: Document,
  pageUrl: string,
  options: ExtractOptions,
): RankInput[] {
  const pageCandidates = collectPageCandidate(doc, pageUrl, options);
  if (blockedPageDocuments.has(doc)) return [];
  return [
    ...pageCandidates,
    ...collectXiaohongshu(doc, pageUrl, options),
    ...collectDouyin(doc, pageUrl, options),
    ...collectGeneric(doc, pageUrl, options),
  ];
}
