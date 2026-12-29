import type { CandidateItem } from "@/types/candidate";
import { collectAll } from "./collect";
import {
  normalizeUrl,
  resolveDocument,
  resolvePageUrl,
  type ExtractOptions,
} from "./dom";
import { rankCandidates, type RankInput } from "./rank";

function richer(a: CandidateItem, b: CandidateItem): CandidateItem {
  const score = (item: CandidateItem) =>
    (item.textSnapshot ? 8 : 0) +
    (item.thumbnail ? 4 : 0) +
    (item.snippet ? 2 : 0) +
    (item.author ? 1 : 0) +
    Math.min(item.title.length, 80) / 80;
  const [preferred, fallback] = score(b) > score(a) ? [b, a] : [a, b];
  return {
    ...fallback,
    ...preferred,
    snippet: preferred.snippet || fallback.snippet,
    thumbnail: preferred.thumbnail || fallback.thumbnail,
    author: preferred.author || fallback.author,
    textSnapshot: preferred.textSnapshot || fallback.textSnapshot,
    snapshotMedia: preferred.snapshotMedia?.length
      ? preferred.snapshotMedia
      : fallback.snapshotMedia,
  };
}

function dedupe(inputs: RankInput[]): RankInput[] {
  const byUrl = new Map<string, RankInput>();
  for (const entry of inputs) {
    const key = normalizeUrl(entry.item.url);
    const existing = byUrl.get(key);
    if (!existing) {
      byUrl.set(key, { ...entry, item: { ...entry.item, url: key, id: entry.item.id } });
      continue;
    }
    const mergedItem = richer(existing.item, entry.item);
    byUrl.set(key, {
      item: { ...mergedItem, url: key, id: existing.item.id },
      inViewport: existing.inViewport || entry.inViewport,
      inMain: existing.inMain || entry.inMain,
      inNav: existing.inNav && entry.inNav,
      isPage: existing.isPage || entry.isPage,
    });
  }
  return [...byUrl.values()];
}

/**
 * Extract ranked page candidates from a Document or HTML string.
 * HTML-string path uses `DOMParser` in the browser, or `options.parseHtml` in tests.
 */
export function extractCandidates(
  source: Document | string,
  options: ExtractOptions = {},
): CandidateItem[] {
  const doc = resolveDocument(source, options);
  if (!doc) return [];
  const pageUrl = resolvePageUrl(doc, options.pageUrl);
  const raw = collectAll(doc, pageUrl, options);
  return rankCandidates(dedupe(raw), options.limit ?? 20);
}

export function extractFromHtml(
  html: string,
  pageUrl: string,
  options: Omit<ExtractOptions, "pageUrl"> = {},
): CandidateItem[] {
  return extractCandidates(html, { ...options, pageUrl });
}
